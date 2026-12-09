import { describe, expect, it } from "vitest";
import {
  ActionLog,
  PhoneHarnessController,
  buildCommand,
  checkBlocked,
  describeAction,
  encodeAdbText,
  isValidPackageName,
  isValidPhoneNumber,
  logSummary,
  maskPhoneNumber,
  parseAdbDevices,
  validateAction,
  type CommandRunner,
  type PhoneAction,
} from "../src/shared/phoneHarness";

function fakeRunner(exitCode = 0, stdout = ""): CommandRunner & { calls: string[][] } {
  const calls: string[][] = [];
  return {
    calls,
    async run(args: string[]) {
      calls.push(args);
      return { exitCode, stdout, stderr: "" };
    },
  };
}

function controller(runner = fakeRunner()) {
  return new PhoneHarnessController({ runner, now: () => new Date("2026-12-09T08:00:00.000Z") });
}

describe("Blocklist", () => {
  it("verweigert eine Banking-App (Sparkasse)", () => {
    const result = checkBlocked({ kind: "openApp", packageName: "com.sparkasse.app", appName: "Sparkasse" });
    expect(result.blocked).toBe(true);
    expect(result.reason).toContain("blockiert");
  });

  it("verweigert PayPal über den App-Namen", () => {
    const result = checkBlocked({ kind: "openApp", packageName: "com.example.pay", appName: "PayPal" });
    expect(result.blocked).toBe(true);
  });

  it("verweigert einen Passwort-Manager (Bitwarden)", () => {
    const result = checkBlocked({ kind: "openApp", packageName: "com.x8bit.bitwarden" });
    expect(result.blocked).toBe(true);
  });

  it("verweigert Sicherheits-Einstellungen (PIN ändern)", () => {
    const result = checkBlocked({
      kind: "openApp",
      packageName: "com.android.settings",
      targetHint: "PIN ändern",
    });
    expect(result.blocked).toBe(true);
    expect(result.reason).toContain("PIN");
  });

  it("erlaubt normale Einstellungen ohne Sicherheits-Bezug", () => {
    const result = checkBlocked({
      kind: "openApp",
      packageName: "com.android.settings",
      targetHint: "WLAN",
    });
    expect(result.blocked).toBe(false);
  });

  it("verweigert Tippen, wenn auf dem Handy eine Banking-App offen ist", () => {
    const result = checkBlocked(
      { kind: "tap", x: 100, y: 200 },
      { currentPackage: "de.ing.banking" },
    );
    expect(result.blocked).toBe(true);
  });

  it("verweigert Texteingabe in ein Passwort-Feld", () => {
    const result = checkBlocked({ kind: "type", text: "geheim123", fieldType: "password" });
    expect(result.blocked).toBe(true);
    expect(result.reason).toContain("Passwort");
  });

  it("verweigert Texteingabe in ein TAN-Feld über die Beschriftung", () => {
    const result = checkBlocked({ kind: "type", text: "123456", fieldLabel: "photoTAN eingeben" });
    expect(result.blocked).toBe(true);
  });

  it("erlaubt Texteingabe in ein normales Feld", () => {
    const result = checkBlocked({ kind: "type", text: "Hallo Welt", fieldLabel: "Nachricht" });
    expect(result.blocked).toBe(false);
  });

  it("verweigert Anrufe auf teure Sondernummern", () => {
    const result = checkBlocked({ kind: "call", number: "0900 123456" });
    expect(result.blocked).toBe(true);
    expect(result.reason).toContain("Sondernummer");
  });

  it("verweigert automatische Notrufe", () => {
    const result = checkBlocked({ kind: "call", number: "112" });
    expect(result.blocked).toBe(true);
    expect(result.reason).toContain("Notruf");
  });

  it("erlaubt eine normale App (WhatsApp)", () => {
    const result = checkBlocked({ kind: "openApp", packageName: "com.whatsapp", appName: "WhatsApp" });
    expect(result.blocked).toBe(false);
  });
});

describe("Freigabe-Zustandsmaschine", () => {
  it("normale Aktion: vorgeschlagen → freigegeben → ausgeführt", async () => {
    const runner = fakeRunner();
    const c = controller(runner);
    const proposal = c.propose({ kind: "tap", x: 500, y: 1000 });
    expect(proposal.status).toBe("vorgeschlagen");

    const early = await c.execute(proposal.id);
    expect(early.ok).toBe(false);
    expect(runner.calls).toHaveLength(0);

    c.approve(proposal.id);
    expect(c.getProposal(proposal.id)?.status).toBe("freigegeben");

    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(true);
    expect(c.getProposal(proposal.id)?.status).toBe("ausgefuehrt");
    expect(runner.calls).toEqual([["adb", "shell", "input", "tap", "500", "1000"]]);
  });

  it("Anruf braucht zwei getrennte Bestätigungen", async () => {
    const runner = fakeRunner();
    const c = controller(runner);
    const proposal = c.propose({ kind: "call", number: "+49 171 2345678" });
    expect(c.confirmationLabel(proposal)).toBe("Anruf vorbereiten");

    c.approve(proposal.id);
    const prepared = c.getProposal(proposal.id);
    expect(prepared?.status).toBe("anruf-vorbereitet");
    expect(c.confirmationLabel(prepared!)).toBe("Ja, wirklich anrufen");

    const tooEarly = await c.execute(proposal.id);
    expect(tooEarly.ok).toBe(false);
    expect(tooEarly.message).toContain("wirklich anrufen");
    expect(runner.calls).toHaveLength(0);

    c.approve(proposal.id);
    expect(c.getProposal(proposal.id)?.status).toBe("freigegeben");

    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(true);
    expect(runner.calls[0]).toContain("tel:+491712345678");
  });

  it("blockierte Aktion kann nie freigegeben werden", async () => {
    const runner = fakeRunner();
    const c = controller(runner);
    const proposal = c.propose({ kind: "openApp", packageName: "com.paypal.android.p2pmobile" });
    expect(proposal.status).toBe("blockiert");
    c.approve(proposal.id);
    expect(c.getProposal(proposal.id)?.status).toBe("blockiert");
    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(false);
    expect(runner.calls).toHaveLength(0);
  });

  it("Abbruch vor dem Ausführen verhindert die Ausführung", async () => {
    const runner = fakeRunner();
    const c = controller(runner);
    const proposal = c.propose({ kind: "home" });
    c.approve(proposal.id);
    c.abort(proposal.id);
    expect(c.getProposal(proposal.id)?.status).toBe("abgebrochen");
    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(false);
    expect(runner.calls).toHaveLength(0);
  });

  it("Not-Aus bricht offene Aktionen ab und blockiert neue", async () => {
    const runner = fakeRunner();
    const c = controller(runner);
    const p1 = c.propose({ kind: "tap", x: 10, y: 10 });
    c.approve(p1.id);

    c.emergencyStop();
    expect(c.isEmergencyStopped()).toBe(true);
    expect(c.getProposal(p1.id)?.status).toBe("abgebrochen");

    const result = await c.execute(p1.id);
    expect(result.ok).toBe(false);
    expect(runner.calls).toHaveLength(0);

    const p2 = c.propose({ kind: "home" });
    expect(p2.status).toBe("blockiert");
    expect(p2.reason).toContain("Not-Aus");
  });

  it("nach Zurücksetzen des Not-Aus geht es wieder", async () => {
    const runner = fakeRunner();
    const c = controller(runner);
    c.emergencyStop();
    c.resetEmergencyStop();
    const proposal = c.propose({ kind: "back" });
    expect(proposal.status).toBe("vorgeschlagen");
    c.approve(proposal.id);
    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(true);
  });

  it("fehlgeschlagener Befehl wird ehrlich gemeldet", async () => {
    const runner = fakeRunner(1);
    const c = controller(runner);
    const proposal = c.propose({ kind: "home" });
    c.approve(proposal.id);
    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("verbunden");
    expect(c.getProposal(proposal.id)?.status).toBe("abgebrochen");
  });
});

describe("Befehls-Bau und Validierung", () => {
  it("baut das Tap-Array korrekt", () => {
    expect(buildCommand({ kind: "tap", x: 540, y: 1200 })).toEqual([
      "adb", "shell", "input", "tap", "540", "1200",
    ]);
  });

  it("baut das Swipe-Array mit Standard-Dauer", () => {
    expect(buildCommand({ kind: "swipe", x1: 100, y1: 2000, x2: 100, y2: 500 })).toEqual([
      "adb", "shell", "input", "swipe", "100", "2000", "100", "500", "300",
    ]);
  });

  it("baut das OpenApp-Array korrekt", () => {
    expect(buildCommand({ kind: "openApp", packageName: "com.whatsapp" })).toEqual([
      "adb", "shell", "monkey", "-p", "com.whatsapp", "-c", "android.intent.category.LAUNCHER", "1",
    ]);
  });

  it("baut Zurück- und Home-Tasten korrekt", () => {
    expect(buildCommand({ kind: "back" })).toEqual(["adb", "shell", "input", "keyevent", "4"]);
    expect(buildCommand({ kind: "home" })).toEqual(["adb", "shell", "input", "keyevent", "3"]);
  });

  it("kodiert Leerzeichen und Sonderzeichen im Text", () => {
    expect(encodeAdbText("Hallo Welt")).toBe("Hallo%sWelt");
    expect(encodeAdbText("a;b")).toBe("a\\;b");
    expect(buildCommand({ kind: "type", text: "Guten Morgen" })).toEqual([
      "adb", "shell", "input", "text", "Guten%sMorgen",
    ]);
  });

  it("lehnt Koordinaten außerhalb des Bildschirms ab", () => {
    const result = validateAction({ kind: "tap", x: 2000, y: 100 });
    expect(result.ok).toBe(false);
    expect(result.errors[0]).toContain("außerhalb");
    expect(() => buildCommand({ kind: "tap", x: -5, y: 100 })).toThrow();
  });

  it("lehnt ungültige Paketnamen ab", () => {
    expect(isValidPackageName("com.whatsapp")).toBe(true);
    expect(isValidPackageName("whatsapp")).toBe(false);
    expect(isValidPackageName("com.whatsapp; rm -rf")).toBe(false);
    expect(validateAction({ kind: "openApp", packageName: "kein paket!" }).ok).toBe(false);
  });

  it("prüft Telefonnummern-Formate", () => {
    expect(isValidPhoneNumber("+49 171 2345678")).toBe(true);
    expect(isValidPhoneNumber("0171-2345678")).toBe(true);
    expect(isValidPhoneNumber("abc")).toBe(false);
    expect(isValidPhoneNumber("12")).toBe(false);
    expect(isValidPhoneNumber("+49; rm -rf /")).toBe(false);
  });

  it("lehnt leeren und zu langen Text ab", () => {
    expect(validateAction({ kind: "type", text: "" }).ok).toBe(false);
    expect(validateAction({ kind: "type", text: "x".repeat(501) }).ok).toBe(false);
  });
});

describe("Aktionsprotokoll (ohne Inhalte)", () => {
  it("speichert keinen getippten Text im Protokoll", async () => {
    const c = controller();
    const secret = "Mein geheimer Nachrichtentext";
    const proposal = c.propose({ kind: "type", text: secret });
    c.approve(proposal.id);
    await c.execute(proposal.id);
    const exported = c.log.exportText();
    expect(exported).not.toContain(secret);
    expect(exported).toContain("Inhalt nicht gespeichert");
  });

  it("maskiert Telefonnummern im Protokoll", async () => {
    const c = controller();
    const proposal = c.propose({ kind: "call", number: "+49 171 2345678" });
    c.approve(proposal.id);
    c.approve(proposal.id);
    await c.execute(proposal.id);
    const exported = c.log.exportText();
    expect(exported).not.toContain("2345678");
    expect(exported).toContain("***78");
    expect(maskPhoneNumber("+49 171 2345678")).toBe("***78");
  });

  it("Screenshot-Inhalt landet nicht im Protokoll", async () => {
    const runner = fakeRunner(0, "FAKE-PNG-BYTES");
    const c = controller(runner);
    const proposal = c.propose({ kind: "screenshot" });
    c.approve(proposal.id);
    const result = await c.execute(proposal.id);
    expect(result.ok).toBe(true);
    expect(result.screenshotSize).toBe("FAKE-PNG-BYTES".length);
    expect(c.log.exportText()).not.toContain("FAKE-PNG-BYTES");
    expect(c.log.exportText()).toContain("nicht gespeichert");
  });

  it("Ring-Puffer wirft alte Einträge raus", () => {
    const log = new ActionLog(3);
    for (let i = 0; i < 5; i++) {
      log.add({
        timestamp: `2026-12-09T08:0${i}:00.000Z`,
        actionKind: "tap",
        summary: `Tippen ${i}`,
        result: "ausgefuehrt",
      });
    }
    expect(log.size).toBe(3);
    expect(log.all()[0].summary).toBe("Tippen 2");
  });

  it("Protokoll-Export enthält Zeitstempel und Ergebnis", () => {
    const log = new ActionLog();
    log.add({
      timestamp: "2026-12-09T08:00:00.000Z",
      actionKind: "home",
      summary: logSummary({ kind: "home" }),
      result: "ausgefuehrt",
    });
    const text = log.exportText();
    expect(text).toContain("2026-12-09T08:00:00.000Z");
    expect(text).toContain("ausgefuehrt");
  });

  it("Freigabekarte zeigt den Text, das Protokoll nicht", () => {
    const action: PhoneAction = { kind: "type", text: "Hallo Mama" };
    expect(describeAction(action)).toContain("Hallo Mama");
    expect(logSummary(action)).not.toContain("Hallo Mama");
  });
});

describe("Verbindungs-Prüfung (adb devices)", () => {
  it("erkennt ein verbundenes Handy", () => {
    const result = parseAdbDevices("List of devices attached\nABC123\tdevice\n");
    expect(result.status).toBe("verbunden");
    expect(result.message).toContain("bereit");
  });

  it("erkennt unauthorized und erklärt den RSA-Schritt", () => {
    const result = parseAdbDevices("List of devices attached\nABC123\tunauthorized\n");
    expect(result.status).toBe("unauthorized");
    expect(result.hint).toContain("RSA-Fingerabdruck");
  });

  it("erkennt offline", () => {
    const result = parseAdbDevices("List of devices attached\nABC123\toffline\n");
    expect(result.status).toBe("offline");
  });

  it("erkennt: kein Handy gefunden", () => {
    const result = parseAdbDevices("List of devices attached\n\n");
    expect(result.status).toBe("nicht-gefunden");
    expect(result.hint).toContain("USB-Debugging");
  });

  it("erkennt mehrere Geräte", () => {
    const result = parseAdbDevices("List of devices attached\nA1\tdevice\nB2\tdevice\n");
    expect(result.status).toBe("mehrere");
  });

  it("ignoriert Daemon-Meldungen", () => {
    const output = "* daemon not running; starting now at tcp:5037\n* daemon started successfully\nList of devices attached\nABC123\tdevice\n";
    const result = parseAdbDevices(output);
    expect(result.status).toBe("verbunden");
    expect(result.devices).toHaveLength(1);
  });

  it("checkConnection nutzt den Runner mit Argument-Array", async () => {
    const runner = fakeRunner(0, "List of devices attached\nABC123\tdevice\n");
    const c = controller(runner);
    const result = await c.checkConnection();
    expect(result.status).toBe("verbunden");
    expect(runner.calls).toEqual([["adb", "devices"]]);
  });
});
