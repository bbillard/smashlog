/*
 * Résolution de l'alias « @/ » pour les tests unitaires des fonctions pures.
 * Les tests sont compilés par tsc (tsconfig.test.json) en CommonJS dans
 * .test-build/ puis lancés avec le runner intégré de Node (node:test) — pas de
 * dépendance de test supplémentaire. tsc ne réécrit pas les alias « paths » :
 * ce hook redirige « @/x » vers « .test-build/x » au moment du require.
 */
const Module = require("module");
const path = require("path");

const BUILD_ROOT = path.resolve(__dirname, "..", ".test-build");
const originalResolve = Module._resolveFilename;

Module._resolveFilename = function resolveWithAlias(request, ...rest) {
  if (request.startsWith("@/")) {
    return originalResolve.call(this, path.join(BUILD_ROOT, request.slice(2)), ...rest);
  }
  return originalResolve.call(this, request, ...rest);
};
