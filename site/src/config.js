const DEFAULT_OUT = "dist";
const DEFAULT_REPOSITORY = "smyGitt/HuMidi-Roblox-Piano-Autoplayer";

export function parseArgs(argv) {
  const options = { out: DEFAULT_OUT, repo: DEFAULT_REPOSITORY };
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i].replace(/^--/, "");
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`${argv[i]} needs a value`);
    options[flag] = value;
  }
  return options;
}

export function baseUrlFor(repository) {
  const [owner, name] = repository.split("/");
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}
