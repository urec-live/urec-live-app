function validateProductionOrigin(value) {
  const origin = new URL(value);
  const host = origin.hostname.toLowerCase();
  if ((value !== origin.origin && value !== origin.origin + '/') || origin.protocol !== 'https:' || origin.username || origin.password ||
      origin.pathname !== '/' || origin.search || origin.hash ||
      !host.includes('.') || host.endsWith('.') || /\.(localhost|local|internal|test|invalid|example)$/.test(host) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    throw new Error('Expected a public HTTPS DNS origin without an API path, query, or credentials.');
  }
  return origin.origin;
}

if (require.main === module &&
    (process.argv.includes('--production') || process.env.EAS_BUILD_PROFILE === 'production')) {
  try {
    validateProductionOrigin(process.env.EXPO_PUBLIC_BACKEND_ORIGIN);
  } catch {
    console.error('Set EXPO_PUBLIC_BACKEND_ORIGIN to the approved public HTTPS backend origin before building.');
    process.exitCode = 1;
  }
}

module.exports = { validateProductionOrigin };
