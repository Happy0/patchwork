const nest = require("depnest");
const displaySheet = require('../../sheet/display')
const Value = require('mutant/value');
const onceTrue = require("mutant/once-true");
const h = require('mutant/h')

exports.needs = nest({
    'sbot.obs.connection': 'first',
    'intl.sync.i18n': 'first'
})

exports.gives = nest("invite.create");

exports.create = function (api) {
  const i18n = api.intl.sync.i18n

  return nest("invite.create", function () {
    displaySheet((close) => {

      const input = h("input", {
        style: {
          "font-size": "200%",
          "margin-top": "20px",
          width: "100%",
        },
        readonly: "readonly",
        placeholder: i18n(""),
        value: createInvite(api.sbot.obs.connection)
      });
      setTimeout(() => {
        input.focus();
        input.select();
      }, 5);
      return {
        content: h(
          "div",
          {
            style: {
              padding: "20px",
            },
          },
          [
            h(
              "h2",
              {
                style: {
                  "font-weight": "normal",
                },
              },
              [
                i18n(
                  "Send this invite code to the Poncho Wonky user you wish to connect with directly and befriend automatically.",
                ),
              ],
            ),
            input,
          ],
        ),
        footer: [
          h(
            "button -save",
            {
              "ev-click": () => {
                navigator.clipboard.writeText(`dht:${input.value}`)
              },
            },
            [i18n("Copy to Clipboard")],
          ),
          h(
            "button -cancel",
            {
              "ev-click": close,
            },
            i18n("Cancel"),
          ),
        ],
      };
    });
  });
};

function createInvite(connection) {
    const value = Value();

    onceTrue(connection, (conn) => {
        const twoWeeksMs = 1_209_600_000;
        conn.ssbDhtV2.createInvite('wip', Date.now() + twoWeeksMs,  (err, result) => {
            if (!err) {
                value.set("dht:" + result);
            }
        })
    })

    return value;
}