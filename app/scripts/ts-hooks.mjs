// Lets plain Node run the TypeScript engine (extension-less relative imports → .ts).
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    if (err?.code === 'ERR_MODULE_NOT_FOUND' && /^\.\.?\//.test(specifier) && !specifier.endsWith('.ts')) return next(specifier + '.ts', context);
    throw err;
  }
}
