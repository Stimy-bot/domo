import { verifyEmail } from '@domo/client';
import React, { useEffect, useState } from 'react';

export const VerifyEmailPage: React.FC = () => {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const queryParams = new URLSearchParams(window.location.search);
    const code = queryParams.get('code');

    if (!code) {
      setStatus('error');
      setErrorMessage('No verification code provided in the link.');
      return;
    }

    verifyEmail(code)
      .then(() => {
        setStatus('success');
      })
      .catch((err: unknown) => {
        setStatus('error');
        const errObj = err as { response?: { data?: { message?: string } }; message?: string };
        setErrorMessage(
          errObj.response?.data?.message ||
            errObj.message ||
            'Email verification failed or expired.',
        );
      });
  }, []);

  return React.createElement(
    'div',
    {
      className: 'min-h-screen flex items-center justify-center bg-gray-50 dark:bg-zinc-950 p-6',
    },
    React.createElement(
      'div',
      {
        className:
          'max-w-md w-full bg-white dark:bg-zinc-900 rounded-2xl shadow-xl p-8 text-center border border-gray-100 dark:border-zinc-800',
      },
      status === 'loading' &&
        React.createElement(
          'div',
          { className: 'space-y-4 animate-pulse' },
          React.createElement('div', {
            className: 'w-12 h-12 bg-blue-100 dark:bg-blue-900/40 rounded-full mx-auto',
          }),
          React.createElement(
            'h2',
            { className: 'text-xl font-bold text-gray-900 dark:text-white' },
            'Verifying your email...',
          ),
          React.createElement(
            'p',
            { className: 'text-sm text-gray-500 dark:text-gray-400' },
            'Please wait while we confirm your email address.',
          ),
        ),
      status === 'success' &&
        React.createElement(
          'div',
          { className: 'space-y-4' },
          React.createElement(
            'div',
            {
              className:
                'w-16 h-16 bg-green-100 dark:bg-green-900/30 text-green-600 rounded-full flex items-center justify-center mx-auto',
            },
            React.createElement(
              'svg',
              { className: 'w-8 h-8', fill: 'none', viewBox: '0 0 24 24', stroke: 'currentColor' },
              React.createElement('path', {
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                strokeWidth: 3,
                d: 'M5 13l4 4L19 7',
              }),
            ),
          ),
          React.createElement(
            'h2',
            { className: 'text-xl font-bold text-gray-900 dark:text-white' },
            'Email Verified Successfully!',
          ),
          React.createElement(
            'p',
            { className: 'text-sm text-gray-500 dark:text-gray-400' },
            'Your email has been verified. You can now access all features of your account.',
          ),
          React.createElement(
            'a',
            {
              href: '/',
              className:
                'mt-4 inline-block w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all shadow-lg',
            },
            'Go to Dashboard',
          ),
        ),
      status === 'error' &&
        React.createElement(
          'div',
          { className: 'space-y-4' },
          React.createElement(
            'div',
            {
              className:
                'w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 rounded-full flex items-center justify-center mx-auto',
            },
            React.createElement(
              'svg',
              { className: 'w-8 h-8', fill: 'none', viewBox: '0 0 24 24', stroke: 'currentColor' },
              React.createElement('path', {
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                strokeWidth: 3,
                d: 'M6 18L18 6M6 6l12 12',
              }),
            ),
          ),
          React.createElement(
            'h2',
            { className: 'text-xl font-bold text-gray-900 dark:text-white' },
            'Verification Failed',
          ),
          React.createElement(
            'p',
            { className: 'text-sm text-red-600 dark:text-red-400' },
            errorMessage || 'The verification link is invalid or has expired.',
          ),
          React.createElement(
            'a',
            {
              href: '/login',
              className:
                'mt-4 inline-block w-full py-3 bg-gray-200 dark:bg-zinc-800 hover:bg-gray-300 text-gray-900 dark:text-white font-semibold rounded-xl transition-all',
            },
            'Return to Login',
          ),
        ),
    ),
  );
};
