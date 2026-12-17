// Expo's own settings, plus one thing: a picture from lucide-react-native is taken from its own file. Importing from the package's front door
// brings all of its 1,700 pictures into the app; the website would have to download them.
const fs = require("node:fs");
const path = require("node:path");

const LUCIDE = "lucide-react-native";

function oneByOne({ types: t }) {
  const files = new Map();
  const front = fs.readFileSync(path.join(__dirname, "node_modules", LUCIDE, "dist", "esm", `${LUCIDE}.mjs`), "utf8");
  for (const [, names, file] of front.matchAll(/export \{([^}]+)\} from '\.\/icons\/([a-z0-9-]+)\.mjs'/g)) for (const [, name] of names.matchAll(/default as (\w+)/g)) files.set(name, file);
  return {
    name: "lucide-one-by-one",
    visitor: {
      ImportDeclaration(at) {
        const { source, specifiers, importKind } = at.node;
        if (source.value !== LUCIDE || importKind === "type") return;
        const kept = [];
        const own = [];
        for (const s of specifiers) {
          const file = t.isImportSpecifier(s) && s.importKind !== "type" ? files.get(s.imported.name) : undefined;
          if (file) own.push(t.importDeclaration([t.importDefaultSpecifier(s.local)], t.stringLiteral(`${LUCIDE}/icons/${file}`)));
          // what is only a type is gone after the build, but not yet here: `type X` stays, and Expo's preset removes it
          else kept.push(s);
        }
        if (own.length) at.replaceWithMultiple([...(kept.length ? [t.importDeclaration(kept, t.stringLiteral(LUCIDE))] : []), ...own]);
      },
    },
  };
}

module.exports = (api) => {
  api.cache(true);
  return { presets: ["babel-preset-expo"], plugins: [oneByOne] };
};
