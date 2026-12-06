// libs/shared/forms/src/lib/appProfile.tsx
import { update as updateUser } from '@domo/client';
import { emailRegex, phoneRegex, pwRegex } from '@domo/constants';
import { storage } from '@domo/firebase';
import { useAuth } from '@domo/hooks';
import {
  EmailInput,
  type FieldConfig,
  FormFactory,
  ImageInput,
  MainLayout,
  PasswordInput,
  PhoneNumberInput,
  RadioGroup,
  StyledDatePicker,
  type SubmissionResult,
  TextArea,
  TextInput,
} from '@domo/reusableComponents';
import { useAuthStore } from '@domo/state';
import type { AnyFieldApi } from '@tanstack/react-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

type ProfileFormValues = {
  firstName: string;
  lastName: string;
  email: string;
  password?: string;
  confirmPassword?: string;
  profilePicture?: string | File | null;
  bio?: string;
  gender?: string;
  birthDate?: string;
  phone: string;
};

function AppProfile() {
  const { user: authUser } = useAuth();
  const storeUser = useAuthStore((s) => s.user);
  const user = authUser ?? storeUser;
  const queryClient = useQueryClient();

  // 1. Centralized User Extraction
  const profileData = useMemo(() => {
    if (!user) return null;
    const raw = user as any;
    const userData = raw.user ? raw.user : raw.data ? raw.data : raw;

    const fullName = userData.fullName || '';
    const [fallbackFirst = '', ...restName] = fullName.split(' ');
    const fallbackLast = restName.join(' ');

    return {
      id: userData.id || userData._id || '',
      firstName: userData.firstName || fallbackFirst,
      lastName: userData.lastName || fallbackLast,
      email: userData.email || '',
      phone: userData.phone || '',
      verified: userData.isEmailVerified === true || userData.verified === true,
      createdAt: userData.createdAt ? new Date(userData.createdAt).toLocaleDateString() : '',
      profilePicture: userData.profilePictureUrl || userData.profilePicture || null,
      bio: userData.bio || '',
      gender: userData.gender || 'prefer-not-to-say',
      birthDate: userData.birthDate ? new Date(userData.birthDate).toISOString().split('T')[0] : '',
    };
  }, [user]);

  const { mutateAsync: updateAccountAsync } = useMutation({
    mutationFn: async (payload: Partial<ProfileFormValues> & { profilePictureUrl?: string }) => {
      const userPayload: any = { ...payload };

      if (payload.birthDate && typeof payload.birthDate === 'string') {
        userPayload.birthDate = new Date(payload.birthDate);
      }

      if (!profileData?.id) {
        throw new Error('User ID is missing');
      }

      const res = await updateUser(profileData.id, userPayload);
      return (res as any)?.data ?? res;
    },
    onSuccess: (res) => {
      const updatedUser = (res as any)?.user ?? res;
      if (updatedUser && typeof updatedUser === 'object') {
        useAuthStore.getState().setUser(updatedUser);
      }
      queryClient.invalidateQueries({ queryKey: ['users', 'currentUser'] });
    },
  });

  if (!user || !profileData) return <div className='p-20 text-center dark:text-white'>Loading profile...</div>;

  // 3. Handle Submit with Firebase Upload
  const handleProfileSubmit = async ({
    value,
  }: {
    value: ProfileFormValues;
  }): Promise<SubmissionResult> => {
    try {
      let profilePictureUrl =
        typeof value.profilePicture === 'string'
          ? value.profilePicture
          : profileData.profilePicture;

      // Handle actual File upload to Firebase
      if (value.profilePicture instanceof File) {
        try {
          if (!storage) {
            console.error('Firebase storage is not initialized');
            return {
              success: false,
              message: 'Cloud storage not initialized.',
            };
          }
          const storageRef = ref(storage, `avatars/${profileData.id}-${Date.now()}`);
          const snapshot = await uploadBytes(storageRef, value.profilePicture);
          profilePictureUrl = await getDownloadURL(snapshot.ref);
        } catch (fbError) {
          console.error('Firebase Upload Error:', fbError);
          return {
            success: false,
            message: 'Cloud storage upload failed. Check your API keys.',
          };
        }
      }

      const { profilePicture, ...restValues } = value;
      const payload = {
        ...restValues,
        phone: value.phone ? value.phone.replace(/[^+\d]/g, '') : '',
        profilePictureUrl, // 👈 Match ASP.NET Core expected property name
      };

      // Clean up passwords if empty
      if (!payload.password) {
        delete payload.password;
        delete payload.confirmPassword;
      }

      await updateAccountAsync(payload);

      return {
        success: true,
        message: 'Profile updated successfully!',
      };
    } catch (error: any) {
      return {
        success: false,
        message: error?.response?.data?.message || error?.message || 'Server update failed.',
      };
    }
  };

  // 4. Form Configurations
  const profileFormOptions = {
    defaultValues: {
      ...profileData,
      password: '',
      confirmPassword: '',
    },
    submitButtonLabel: 'Save Changes',
  };

  const profileFieldsConfig: FieldConfig<ProfileFormValues>[] = [
    {
      name: 'profilePicture',
      label: 'Profile Picture',
      component: ImageInput,
    },
    {
      name: 'firstName',
      label: 'First Name',
      component: TextInput as React.ComponentType<any>,
      placeholder: 'Enter First Name',
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) =>
          value && value.length < 3 ? 'First name must be at least 3 characters' : undefined,
      },
    },
    {
      name: 'lastName',
      label: 'Last Name',
      component: TextInput as React.ComponentType<any>,
      placeholder: 'Enter Last Name',
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) =>
          value && value.length < 3 ? 'Last name must be at least 3 characters' : undefined,
      },
    },
    {
      name: 'phone',
      label: 'Phone Number',
      component: PhoneNumberInput as React.ComponentType<any>,
      placeholder: 'Enter Phone Number',
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) =>
          value && !phoneRegex.test(value.replace(/[^+\d]/g, ''))
            ? 'Invalid phone number format (E.164)'
            : undefined,
      },
    },
    {
      name: 'email',
      label: 'Email',
      component: EmailInput as React.ComponentType<any>,
      placeholder: 'Enter Email',
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) => {
          if (!value) {
            return 'Email is required';
          }
          return emailRegex.test(value) ? undefined : 'Invalid email address format';
        },
      },
      props: { readOnly: true },
    },
    {
      name: 'bio',
      label: 'Bio',
      component: TextArea as React.ComponentType<any>,
      placeholder: 'Tell us about yourself',
    },
    {
      name: 'gender',
      label: 'Gender',
      component: RadioGroup as React.ComponentType<any>,
      props: {
        options: [
          { value: 'male', label: 'Male' },
          { value: 'female', label: 'Female' },
          { value: 'prefer-not-to-say', label: 'Prefer not to say' },
        ],
      },
    },
    {
      name: 'birthDate',
      label: 'Birth Date',
      component: StyledDatePicker as React.ComponentType<any>,
      props: {
        type: 'date',
      },
    },
    {
      name: 'password',
      label: 'New Password (optional)',
      component: PasswordInput as React.ComponentType<any>,
      placeholder: 'Enter New Password',
      props: {
        autoComplete: 'new-password',
      },
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) =>
          value && !pwRegex.test(value)
            ? '8+ chars, upper, lower, number & special char'
            : undefined,
      },
    },
    {
      name: 'confirmPassword',
      label: 'Confirm Password',
      component: PasswordInput as React.ComponentType<any>,
      placeholder: 'Confirm New Password',
      props: {
        autoComplete: 'new-password',
      },
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({
          value,
          fieldApi,
        }: {
          value: string;
          fieldApi: AnyFieldApi;
        }) => {
          const pw = fieldApi.form.getFieldValue('password');
          return pw && value !== pw ? 'Passwords do not match' : undefined;
        },
        onChangeListenTo: ['password'],
      },
    },
  ];

  return (
    <MainLayout>
      <main className='container md:w-150 mx-auto py-20 px-4'>
        <div className='w-full m-w-sm mx-auto'>
          <h2 className='text-3xl font-bold text-center mb-2 dark:text-white'>
            {profileData.firstName}'s Account
          </h2>
          <p className='text-center text-gray-500 text-sm mb-6'>
            Member since {profileData.createdAt}
          </p>

          {!profileData.verified && (
            <div className='p-4 mb-6 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl flex items-center gap-3'>
              <span className='text-xl'>⚠️</span>
              <Link
                to='/email/verify?code=manual'
                className='text-sm font-medium hover:underline hover:text-amber-900 transition-colors'
              >
                Click here to resend verification link or enter code.
              </Link>
            </div>
          )}

          <FormFactory
            formOptions={profileFormOptions}
            fieldsConfig={profileFieldsConfig}
            onValidSubmit={handleProfileSubmit}
            submitButtonText='Update Profile'
          />
        </div>
      </main>
    </MainLayout>
  );
}

export { AppProfile };
