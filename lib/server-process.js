const fs = require("fs");
const Path = require("path");
const spawn = require("child_process").spawn;
const fixPath = require("fix-path");
const broadcast = require("broadcast-stream");

const { DhtInvite } = require("ssb-dht-invite");

const createSbot = (ssbConfig) => {
  return require("secret-stack")()
  .use(require("ssb-db"))
  .use(require("ssb-conn"))
 // .use(require("ssb-lan"))
  .use(require("ssb-logging"))
  .use(require("ssb-master"))
  .use(require("ssb-no-auth"))
  .use(require("ssb-replicate"))
  .use(require("ssb-unix-socket"))
  .use(require("ssb-friends")) // not strictly required, but helps ssb-conn a lot
  .use(require("ssb-blobs"))
  .use(require("ssb-backlinks"))
  .use(
    require("ssb-social-index")({
      namespace: "about",
      type: "about",
      destField: "about",
    }),
  )
  .use(require("ssb-private"))
  .use(require("ssb-room/tunnel/client"))
  .use(require("ssb-invite"))
  .use(require("ssb-query"))
  .use(require("ssb-search"))
  .use(require("ssb-ws"))
  .use(require("ssb-tags"))
  .use(require("ssb-ebt"))
  .use(require("./plugins"))
  .use(DhtInvite({
    ssbDir: ssbConfig.path
   }))(ssbConfig)
  };

fixPath();

function start (ssbConfig) {
  const context = {
    sbot: createSbot(ssbConfig),
    config: ssbConfig,
  };
  ssbConfig.manifest = context.sbot.getManifest();
  fs.writeFileSync(
    Path.join(ssbConfig.path, "manifest.json"),
    JSON.stringify(ssbConfig.manifest),
  );
  try {
    process.parentPort.postMessage({type: "server-started", config: ssbConfig});
  } catch (e) {
    serverlog("e", e);
  }

  // check if we are using a custom ssb path (which would break git-ssb-web)
  if (!ssbConfig.customPath) {
    // attempt to run git-ssb if it is installed and in path
    const gitSsb = spawn("git-ssb", ["web"], {
      stdio: "inherit",
    });
    gitSsb.on("error", () => {
      serverlog("git-ssb is not installed, or not available in path");
    });
    process.on("exit", () => {
      gitSsb.kill();
    });
  }

  // TODO: share this properly across modules
const serverlog = (...args) => {
  const msg = args.join(" ");
  console.log(`[SERVER] ${ssbConfig.keys.id} - ${msg}`);
};

  /*
== EPHEMERAL NETWORK BROADCAST ===========================================================================================================
  */

  if (ssbConfig?.ephemeral) {
    // it is an ephemeral network, broadcast it.

    const port = "9300";
    const local = broadcast(port);

    const int = setInterval(() => {
      local.write(JSON.stringify(ssbConfig.ephemeral));
    }, 5000);
  }
};

console.log("FDSDSOFKSOSDFKSKDOFOKSDF")

const configArg = process.argv[2];

console.log(configArg);

const config = JSON.parse(configArg);

start(config);