// The test suite installs Express 4 and Express 5 side by side under npm aliases
// to exercise both runtimes. They are typed as `any` here; the middleware's own
// types are checked against the real `@types/express` in `src/`.
declare module "express4";
declare module "express5";
