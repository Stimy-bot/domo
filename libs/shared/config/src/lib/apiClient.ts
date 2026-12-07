// libs/shared/config/src/lib/apiClient.ts
import { navigate } from '@domo/utils';
import axios from 'axios';
import queryClient from './queryClient';

const viteEnv = (
  import.meta as ImportMeta & {
    env?: Record<string, string | undefined>;
  }
).env;

// Point to your local or deployed .NET backend API
const BASE_URL = viteEnv?.VITE_API_URL || 'http://localhost:5000/api';

const API = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true, // CRITICAL: Sends and receives the .NET auth cookies
});

// Helper to safely parse error data coming from ASP.NET Core
// Helper to safely parse error data without using 'any'
const getErrorData = (error: unknown): Record<string, unknown> => {
  // Use a type guard to safely check the structure of the error object
  const err = error as {
    response?: {
      data?:
        | {
            errors?: Record<string, string[]>;
            title?: string;
            message?: string;
          }
        | string;
    };
  };
  const responseData = err.response?.data;

  // Handle ASP.NET Core validation problem details
  if (
    responseData &&
    typeof responseData === 'object' &&
    'errors' in responseData &&
    responseData.errors
  ) {
    const errorEntries = Object.entries(responseData.errors);
    const displayMessage = errorEntries
      .map(
        ([field, messages]) =>
          `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`,
      )
      .join(' | ');

    return {
      message: responseData.title || 'Validation failed',
      validationErrors: responseData.errors,
      displayMessage,
    };
  }

  if (typeof responseData === 'string') {
    if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(responseData)) {
      return { message: 'API URL mismatch (Received HTML)', errorCode: 'HTML_RESPONSE_ERROR' };
    }
    return { message: responseData };
  }

  return (responseData as Record<string, unknown>) || {};
};

API.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const { response } = error;
    const status = response?.status || 500;
    const data = getErrorData(error);

    // Handle 401 Unauthorized across the app
    if (status === 401) {
      queryClient.clear();

      // Avoid infinite redirect loops if we are already on the login page
      if (window.location.pathname !== '/login') {
        navigate('/login', {
          state: {
            redirectUrl: window.location.pathname,
            message: 'Your session has expired. Please log in again.',
          },
        });
      }
    }

    // Return a standardized error object to your mutations/queries
    return Promise.reject({
      status,
      message: data.displayMessage || data.message || 'An unexpected error occurred',
      ...data,
    });
  },
);

export { API };
