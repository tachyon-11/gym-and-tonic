const configured = process.env.EXPO_PUBLIC_API_BASE_URL;
if (
  configured !== undefined &&
  !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[\w.-]+)*\/?$/i.test(configured)
) {
  throw new Error(
    'EXPO_PUBLIC_API_BASE_URL must be an HTTPS URL without credentials or query parameters.',
  );
}

export const apiBase =
  configured?.replace(/\/$/, '') ?? 'https://gtvoice-lq3yrddzvbiwk.azurewebsites.net/api';

export const circleBase = process.env.EXPO_PUBLIC_CIRCLE_URL?.replace(/\/$/, '');
if (circleBase && !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[\w.-]+)*$/i.test(circleBase))
  throw new Error('EXPO_PUBLIC_CIRCLE_URL must be a trusted HTTPS URL.');
