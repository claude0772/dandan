const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// pdf-lib imports tslib. Metro picks tslib's ESM wrapper (modules/index.js), whose default import is
// undefined in the web bundle, and the app fails at startup. Point it at the plain ES build instead.
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const name = moduleName === 'tslib' ? 'tslib/tslib.es6.js' : moduleName;
  return (upstream ?? context.resolveRequest)(context, name, platform);
};

module.exports = config;
