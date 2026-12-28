const configured = process.env.EXPO_PUBLIC_API_BASE_URL;
if (
  configured !== undefined &&
  !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[\w.-]+)*\/?$/i.test(configured)
) {
  throw new Error(
    'EXPO_PUBLIC_API_BASE_URL must be an HTTPS URL without credentials or query parameters.',
  );
}

const hostedApi = 'https://gtvoice-lq3yrddzvbiwk.azurewebsites.net/api';
export const apiBase = configured?.replace(/\/$/, '') ?? hostedApi;

// The hosted service handles both pairing and Prism. Custom deployments opt in separately.
export const circleBase =
  process.env.EXPO_PUBLIC_CIRCLE_URL?.replace(/\/$/, '') ?? (configured ? undefined : apiBase);
if (circleBase && !/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/[\w.-]+)*$/i.test(circleBase))
  throw new Error('EXPO_PUBLIC_CIRCLE_URL must be a trusted HTTPS URL.');

export const usesHostedPrism = (circleBase ?? apiBase) === hostedApi;
