const fs = require("fs");
const Path = require("path");
const { DatabaseSync } = require("node:sqlite");
const identities = require('../../lib/identities');
const pull = require('pull-stream');

exports.manifest = {
  search: "async",
};

exports.init = (ssb) => {
  const ssbConfig = ssb.config;

  const sqliteIndexPath = Path.join(ssbConfig.path, "full-text-search.sqlite");

  const minisearchIndexPath = Path.join(
    ssbConfig.path,
    "minisearch.index.messagepack",
  );
  const minisearchControlPath = Path.join(
    ssbConfig.path,
    "minisearch.control.messagepack",
  );

  const serverlog = (...args) => {
    const msg = args.join(" ");
    console.log(`[SERVER] ${ssbConfig.keys.id} - ${msg}`);
  };

  const removeOldSearchIndex = (minisearchControlPath, minisearchIndexPath) => {
    if (fs.existsSync(minisearchControlPath)) {
      serverlog("removing old minisearch control file");
      fs.rmSync(minisearchControlPath);
    }

    if (fs.existsSync(minisearchIndexPath)) {
      serverlog("removing old minisearch index file");
      fs.rmSync(minisearchIndexPath);
    }
  };

  const loadOrCreateSqlite = async (sqliteIndexPath) => {
    serverlog("load or create SQLITE");

    const database = new DatabaseSync(sqliteIndexPath);

    // create new file
    serverlog("[SQLITE] creating virtual table.");
    database.exec(`
        CREATE VIRTUAL TABLE IF NOT EXISTS messages USING fts5(key, content, raw, timestamp);
      `);

    if (fs.existsSync(sqliteIndexPath)) {
      // load previous saved work.
      const lastTimeStampQuery = database.prepare(
        `SELECT max(timestamp) as max FROM messages`,
      );

      lastIndexedTimestamp = lastTimeStampQuery.all()[0]["max"];
      serverlog(`LAST TIMESTAMP: ${lastIndexedTimestamp}`);
    }

    if (lastIndexedTimestamp > 0) {
      enableSqliteSearch(database);
    }

    return { database, lastIndexedTimestamp };
  };

  const loadMessagesIntoSQLite = ({
    database,
    controlData,
    delayPullStream = false,
  }) => {
    // if it is an imported account doing first-time sync
    // attempting a pull stream at the same time is very
    // costly for the UI.
    //
    // Let's delay that for 15 minutes.
    if (delayPullStream) {
      serverlog("SQLITE: imported account, delay pulling");
      setTimeout(() => {
        serverlog("SQLITE: delayed pulling about to start...");
        set(ssbConfig.keys.id, "imported", false);
        loadMessagesIntoSQLite({ database, controlData });
      }, 15 * 60000);
      return;
    }

    serverlog("[SQLITE] Starting message indexing pull stream...");
    const insert = database.prepare(
      "INSERT OR REPLACE INTO messages (key, content, raw, timestamp) VALUES (?, ?, ?, ?)",
    );
    database.exec("begin");
    let i = 0;
    pull(
      ssb.messagesByType({
        type: "post",
        live: true,
        gt: lastIndexedTimestamp,
      }),
      pull.map((m) => {
        // serverlog("mapping", JSON.stringify(m, null, 2));
        if (m.sync) return m;
        return {
          key: m.key,
          timestamp: m.timestamp,
          content:
            m.value?.content?.text ??
            m.value?.content?.post ??
            JSON.stringify(m.value?.content),
          raw: JSON.stringify(m),
        };
      }),
      pull.drain((m) => {
        if (m.sync) {
          // finished indexing
          serverlog(
            `SQLITE: finished indexing for now ${lastIndexedTimestamp}`,
          );

          database.exec("commit");
          return;
        } else {
          // serverlog(JSON.stringify(m, null, 2));
          try {
            insert.run(m.key, m.content, m.raw, m.timestamp);
          } catch (e) {
            serverlog("[SQLITE] Problem inserting");
            serverlog(JSON.stringify(m, null, 2));
          }

          i++;
          serverlog(`[SQLITE] insert. last timestamp ${lastIndexedTimestamp}`);
          lastIndexedTimestamp = m.timestamp;
        }
      }),
    );
  };

  removeOldSearchIndex(minisearchControlPath, minisearchIndexPath);

  const dbPromise = loadOrCreateSqlite(sqliteIndexPath)
    .then(({ database, controlData }) => {
      let delayPullStream = false;
      let configuration = identities.configurationForIdentity(ssbConfig.keys.id);
      if (configuration?.imported) {
        delayPullStream = true;
      }
      loadMessagesIntoSQLite({ database, controlData, delayPullStream });

      console.log("database")
      return database;
    })
    .catch((e) => {
      serverlog("[SQLITE] ERROR");
      console.error(JSON.stringify(e));
      throw e;
    });

  return {
    search: (terms, cb) => {
      dbPromise
        .then((database) => {
          const query = database.prepare(`
        SELECT
          *
        FROM
          messages 
        WHERE
          messages
        MATCH
          ?
      `);
          // serverlog(`SEARCH TERMS: ${terms}`);
          const results = query.all(terms);
          // serverlog(JSON.stringify(results, null, 2));
          serverlog(`result count: ${results.length}`);

          cb(null, results);
        })
        .catch((err) => cb(err));
    },
  };
};
