// libs/shared/forms/src/lib/appLogin.tsx
import { login as loginRequest } from '@domo/client';
import { emailRegex, pwRegex } from '@domo/constants';
import {
  EmailInput,
  type FieldConfig,
  FormFactory,
  PasswordInput,
  type SubmissionResult,
} from '@domo/reusableComponents';
import { type User, useAuthStore } from '@domo/state';
import { getGoogleOAuthURL } from '@domo/utils';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

export interface LoginResponse {
  message?: string;
  userId?: string;
  user?: User;
  accessToken?: string;
  refreshToken?: string;
}

type LoginFormValues = {
  email: string;
  password: string;
};

function AppLogin() {
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((s) => s.login);

  const loginFormOptions = {
    defaultValues: {
      email: '',
      password: '',
    },
  };

  const { mutateAsync: loginAsync } = useMutation<LoginResponse, Error, LoginFormValues>({
    mutationFn: async (variables) => {
      // API interceptor already unwraps response.data; support both raw and wrapped shapes safely
      const response = await loginRequest(variables);
      return (
        response && typeof response === 'object' && 'data' in response
          ? (response as { data: LoginResponse }).data
          : response
      ) as LoginResponse;
    },
  });

  const handleLoginSubmit = async ({
    value,
  }: {
    value: LoginFormValues;
  }): Promise<SubmissionResult> => {
    try {
      const response = await loginAsync(value);

      // SUCCESS CASE 1: 2FA Required
      if (response?.userId && !response?.user) {
        sessionStorage.setItem('pending_otp_user_id', response.userId);
        return {
          success: true,
          message: 'Step 1 complete: OTP sent to your phone.',
          redirect: '/verify-otp',
        };
      }

      // SUCCESS CASE 2: Direct Login (ASP.NET returns { user, accessToken, refreshToken })
      if (response?.user) {
        setAuth({
          user: response.user,
          accessToken: response.accessToken ?? 'cookie-session',
          refreshToken: response.refreshToken ?? 'cookie-session',
        });
        queryClient.setQueryData(['auth', 'user'], response.user);
      } else {
        await queryClient.invalidateQueries({ queryKey: ['auth', 'user'] });
      }

      return {
        success: true,
        message: 'You signed in successfully',
        redirect: '/',
      };
    } catch (error: unknown) {
      const errorMessage = (error as { message?: string }).message || 'Invalid email or password';

      return {
        success: false,
        message: errorMessage,
      };
    }
  };

  const loginFieldsConfig: FieldConfig<LoginFormValues>[] = [
    {
      name: 'email',
      label: 'Email address',
      placeholder: 'Enter email',
      component: EmailInput,
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) => {
          if (!value) return 'Email is required';
          if (!emailRegex.test(value)) return 'Invalid email';
          return undefined;
        },
      },
    },
    {
      name: 'password',
      label: 'Password',
      placeholder: 'Enter password',
      component: PasswordInput,
      props: {
        type: 'password',
      },
      validators: {
        onChangeAsyncDebounceMs: 500,
        onChangeAsync: ({ value }: { value: string }) => {
          if (!value) return 'Password is required';
          if (!pwRegex.test(value)) {
            return 'Password must be at least 8 characters and include: 1 Uppercase, 1 Lowercase, 1 Number, and 1 Special Character.';
          }
          return undefined;
        },
      },
    },
  ];

  return (
    <div className='container md:w-150 mx-auto py-20'>
      <div className='w-full m-w-sm mx-auto'>
        <h2 className='font-roboto text-4xl font-bold text-center text-dark-hard dark:text-dark-light'>
          Sign in to your account
        </h2>
        <div className='p-8 rounded-lg border-solid border-dark-light shadow-2xl'>
          <FormFactory
            formOptions={loginFormOptions}
            fieldsConfig={loginFieldsConfig}
            onValidSubmit={handleLoginSubmit}
            submitButtonText='Sign in'
          />
          <div className='flex flex-col mb-6 w-full'>
            <a
              href={getGoogleOAuthURL()}
              className='bg-red-600 text-white text-center font-bold py-4 px-8 rounded-lg hover:opacity-75'
            >
              Login with Google
            </a>
            <Link
              to='/password/forgot'
              className='text-red-600 text-center font-semibold block mt-4'
            >
              Forgot password?
            </Link>
            <p className='text-dark-hard text-sm text-center dark:text-dark-light mt-4'>
              Don&apos;t have an account?{' '}
              <Link to='/register' className='font-bold text-blue-400 hover:underline'>
                Sign up
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export { AppLogin };
