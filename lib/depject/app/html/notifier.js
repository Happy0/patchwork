const nest = require("depnest");
const onceTrue = require("mutant/once-true");
const pull = require("pull-stream");
const preferences = require('../../../../lib/preferences');
const electron = require('electron')
const ssbUri = require("ssb-uri2");

exports.gives = nest("app.html.notifier");

exports.needs = nest({
  "sbot.obs.connection": "first",
});

exports.create = function (api) {
  return nest("app.html.notifier", function () {
    onceTrue(api.sbot.obs.connection, (sbot) => {
      pull(
        sbot.patchwork.notifier.notifications(),
        pull.drain(function (notif) {
        
          const notificationsEnabled = preferences.get(
            "notificationsEnabled",
            true,
          );

          if (notificationsEnabled) {
            // console.log(`notif`, JSON.stringify(notif, null, 2));
            const notification = new Notification(notif.title, {
              body: notif.message,
              icon: notif.icon,
            });

            notification.addEventListener("error", (ev) => {
              console.log(`error notificagtion`, ev);
            });

            notification.addEventListener("failed", (ev) => {
              console.log(`fail notificagtion`, ev);
            });

            notification.onclick = (ev) => {
                console.dir(electron)
              const url = notif.open;
              const anchor = notif.anchor;

              if (ssbUri.isClassicMessageSSBURI(url)) {
                const msgid = ssbUri.toMessageSigil(url);
                electron.ipcRenderer.send("navigate-to-for-id", sbot.id, msgid);
              } else if (ssbUri.isFeedSSBURI(url)) {
                const feedid = ssbUri.toFeedSigil(url);
                  electron.ipcRenderer.send("navigate-to-for-id", sbot.id, feedid);
              } else {
                  electron.ipcRenderer.send("navigate-to-for-id", sbot.id, url, anchor);
              }
            };

            console.dir(notification);
          }
        }),
      );
    });
  });
};
