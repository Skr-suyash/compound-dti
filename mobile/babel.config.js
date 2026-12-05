const path = require("path");
const serverDir = path.resolve(__dirname, "..", "src", "server");

// Shared server code reads NODE_ENV for its dev-only switches. A release build
// inlines NODE_ENV=production, so point those reads at the app's own setting.
function serverEnvPlugin({ types: t }) {
  return {
    visitor: {
      MemberExpression(p, state) {
        const file = state.filename || "";
        if (!file.startsWith(serverDir)) return;
        if (p.matchesPattern("process.env.NODE_ENV"))
          p.replaceWith(t.memberExpression(t.memberExpression(t.identifier("process"), t.identifier("env")), t.identifier("COMPOUND_NODE_ENV")));
      },
    },
  };
}

module.exports = function (api) {
  api.cache(true);
  // babel-preset-expo ships inside expo's own node_modules, so resolve it from there.
  const preset = require.resolve("babel-preset-expo", { paths: [path.dirname(require.resolve("expo/package.json")), __dirname] });
  return { presets: [preset], plugins: [serverEnvPlugin] };
};
