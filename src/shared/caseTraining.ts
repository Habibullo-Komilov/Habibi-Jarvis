/**
 * Fall-Training (Phase 8, v1.3.0) für Habibi Jarvis.
 * Sechs selbst geschriebene Übungsfälle für die Pflegeausbildung:
 * Schlaganfall (FAST), Hypoglykämie, Sturz, Fieber, Atemnot und
 * Blutung. Alle Personen sind erfunden (nur Initialen, keine echten
 * Patientendaten), keine Dosierungen. Reine Logik (testbar) – die
 * Anzeige macht der Renderer. Ehrlich: Jeder Fall ist eine Übung
 * und ersetzt keine Ausbildung. Bei echten Notfällen gilt immer:
 * 112 wählen und Fachpersonal holen.
 */

export interface CaseOption {
  id: string;
  text: string;
  correct: boolean;
  explanation: string;
}

export interface CaseStep {
  id: string;
  prompt: string;
  options: CaseOption[];
}

export interface TrainingCase {
  id: string;
  title: string;
  /** ID der passenden Notfall-Anleitung in Jarvis (z. B. „schlaganfall“). */
  emergencyGuideId: string;
  disclaimer: string;
  situation: string;
  steps: CaseStep[];
  summary: string;
}

export interface CaseSummaryInfo {
  id: string;
  title: string;
  emergencyGuideId: string;
  stepCount: number;
}

export interface StepAnswerResult {
  correct: boolean;
  explanation: string;
  /** Index des nächsten Schritts oder null, wenn der Fall zu Ende ist. */
  nextStepIndex: number | null;
  isLast: boolean;
  /** Notfall-Erinnerung (112), steht bei Notfall-Schritten dabei. */
  emergencyHint: string;
}

export interface CaseResultFeedback {
  stepIndex: number;
  correct: boolean;
  explanation: string;
  correctOptionText: string;
}

export interface CaseResult {
  caseId: string;
  correctCount: number;
  total: number;
  percent: number;
  passed: boolean;
  feedback: CaseResultFeedback[];
  summary: string;
  note: string;
}

export const CASE_DISCLAIMER: string =
  'Übung – ersetzt keine Ausbildung. Alle Personen sind erfunden. Im echten Notfall: 112 wählen und Fachpersonal holen.';

const EMERGENCY_HINT: string = 'Im echten Notfall gilt immer: 112 wählen, Fachpersonal holen, Person nicht allein lassen.';

const CASES: TrainingCase[] = [
  {
    id: 'fall-schlaganfall',
    title: 'Schlaganfall erkennen (FAST)',
    emergencyGuideId: 'schlaganfall',
    disclaimer: CASE_DISCLAIMER,
    situation:
      'Frau K., 78 Jahre, sitzt beim Frühstück. Plötzlich hängt ihr linker Mundwinkel herab, ihre Sprache klingt verwaschen und sie kann den linken Arm nicht mehr richtig heben. Du bist als Auszubildender in der Nähe.',
    steps: [
      {
        id: 'sa-erkennen',
        prompt: 'Was machst du zuerst?',
        options: [
          {
            id: 'fast',
            text: 'FAST-Test machen: Gesicht, Arme, Sprache prüfen',
            correct: true,
            explanation:
              'Richtig: Der FAST-Test hilft, Schlaganfall-Zeichen schnell zu erkennen (Face, Arms, Speech, Time). Hängender Mundwinkel, absinkender Arm und verwaschene Sprache sind klassische Warnzeichen.',
          },
          {
            id: 'warten',
            text: 'Abwarten, ob es nach dem Frühstück besser wird',
            correct: false,
            explanation:
              'Falsch: Beim Schlaganfall zählt jede Minute. Abwarten kann schwere Schäden bedeuten. Warnzeichen sofort ernst nehmen.',
          },
          {
            id: 'wasser',
            text: 'Ein Glas Wasser geben, damit sie sich beruhigt',
            correct: false,
            explanation:
              'Falsch: Bei Schlaganfall-Verdacht nichts zu essen oder zu trinken geben – die Schluckfunktion kann gestört sein (Erstickungsgefahr).',
          },
        ],
      },
      {
        id: 'sa-notruf',
        prompt: 'Der FAST-Test zeigt mehrere Warnzeichen. Was ist der nächste Schritt?',
        options: [
          {
            id: 'notruf',
            text: 'Sofort 112 wählen und Fachpersonal rufen',
            correct: true,
            explanation:
              'Richtig: Bei Schlaganfall-Verdacht immer sofort 112 wählen. Zeit ist entscheidend („Time is brain“). Fachpersonal und Rettungsdienst übernehmen die weitere Versorgung.',
          },
          {
            id: 'bett',
            text: 'Frau K. ins Bett bringen und später nachsehen',
            correct: false,
            explanation:
              'Falsch: Nicht abwarten und nicht allein lassen. Ein Schlaganfall ist ein Notfall – 112 wählen und bei der Person bleiben.',
          },
          {
            id: 'medikament',
            text: 'Ein Medikament aus dem Schrank geben',
            correct: false,
            explanation:
              'Falsch: Keine Medikamente ohne Arztanordnung geben. Beim Schlaganfall hilft nur schnelle Hilfe über den Notruf 112.',
          },
        ],
      },
      {
        id: 'sa-zeit',
        prompt: 'Der Notruf ist abgesetzt. Was ist jetzt wichtig?',
        options: [
          {
            id: 'zeit-notieren',
            text: 'Uhrzeit des Beginns notieren, Frau K. beruhigen und beobachten',
            correct: true,
            explanation:
              'Richtig: Der Zeitpunkt, ab dem die Symptome begannen, ist für die Behandlung im Krankenhaus sehr wichtig. Beruhigen, beobachten und Veränderungen dem Rettungsdienst melden.',
          },
          {
            id: 'aufstehen',
            text: 'Frau K. aufstehen und laufen lassen, um die Beweglichkeit zu testen',
            correct: false,
            explanation:
              'Falsch: Nicht aufstehen lassen – Sturzgefahr und unnötige Belastung. Die Person sicher sitzen oder liegen lassen und beobachten.',
          },
          {
            id: 'essen',
            text: 'Etwas zu essen geben, damit der Kreislauf stabil bleibt',
            correct: false,
            explanation:
              'Falsch: Bei Schlaganfall-Verdacht nichts essen oder trinken geben, bis Fachpersonal die Schluckfunktion geprüft hat.',
          },
        ],
      },
      {
        id: 'sa-uebergabe',
        prompt: 'Der Rettungsdienst ist da. Was übergibst du?',
        options: [
          {
            id: 'uebergabe',
            text: 'Symptome, Beginn-Zeit und Beobachtungen klar weitergeben',
            correct: true,
            explanation:
              'Richtig: Eine klare Übergabe hilft dem Team: Was ist passiert, seit wann, was hat sich verändert? Danach alles dokumentieren.',
          },
          {
            id: 'nichts',
            text: 'Nichts – der Rettungsdienst sieht ja alles selbst',
            correct: false,
            explanation:
              'Falsch: Deine Beobachtungen (besonders die Beginn-Zeit) sind wichtige Informationen für die Behandlung.',
          },
          {
            id: 'diagnose',
            text: 'Eine eigene Diagnose stellen und dem Team vorschreiben',
            correct: false,
            explanation:
              'Falsch: Als Auszubildender stellst du keine Diagnose. Du gibst Beobachtungen weiter – die Diagnose stellt das medizinische Fachpersonal.',
          },
        ],
      },
    ],
    summary:
      'Merke: FAST-Test (Gesicht, Arme, Sprache, Zeit) → bei Warnzeichen sofort 112 → nichts essen/trinken geben → Beginn-Zeit notieren → beobachten und klar übergeben. Beim Schlaganfall zählt jede Minute.',
  },
  {
    id: 'fall-hypoglykaemie',
    title: 'Hypoglykämie (Unterzuckerung)',
    emergencyGuideId: 'hypoglykaemie',
    disclaimer: CASE_DISCLAIMER,
    situation:
      'Herr M., 64 Jahre, hat Diabetes mellitus. Er wirkt plötzlich unruhig, schwitzt stark, zittert und klagt über Heißhunger. Er ist wach und kann sprechen.',
    steps: [
      {
        id: 'hy-erkennen',
        prompt: 'Woran denkst du bei diesen Anzeichen zuerst?',
        options: [
          {
            id: 'hypo',
            text: 'An eine Hypoglykämie (Unterzuckerung)',
            correct: true,
            explanation:
              'Richtig: Schwitzen, Zittern, Heißhunger und Unruhe sind klassische Anzeichen einer Unterzuckerung bei Menschen mit Diabetes.',
          },
          {
            id: 'fieber',
            text: 'An Fieber',
            correct: false,
            explanation:
              'Falsch: Fieber zeigt sich mit erhöhter Temperatur und oft Frieren – Schwitzen, Zittern und Heißhunger passen hier zur Unterzuckerung.',
          },
          {
            id: 'muede',
            text: 'Er ist nur müde und braucht Schlaf',
            correct: false,
            explanation:
              'Falsch: Diese Anzeichen bei einem Menschen mit Diabetes musst du ernst nehmen – eine Unterzuckerung kann sich schnell verschlimmern.',
          },
        ],
      },
      {
        id: 'hy-messen',
        prompt: 'Herr M. ist wach. Was ist der wichtigste nächste Schritt?',
        options: [
          {
            id: 'messen',
            text: 'Blutzucker messen (nach Stationsstandard) und Fachpersonal informieren',
            correct: true,
            explanation:
              'Richtig: Erst messen, dann handeln – so weißt du sicher, ob der Blutzucker niedrig ist. Fachpersonal informieren und nach Stationsstandard vorgehen.',
          },
          {
            id: 'insulin',
            text: 'Insulin geben',
            correct: false,
            explanation:
              'Falsch und gefährlich: Insulin senkt den Blutzucker weiter. Bei Unterzuckerung wäre das genau das Gegenteil des Richtigen.',
          },
          {
            id: 'abwarten',
            text: 'Eine Stunde abwarten und dann schauen',
            correct: false,
            explanation:
              'Falsch: Eine Unterzuckerung kann bis zur Bewusstlosigkeit führen. Nicht abwarten – messen und Hilfe holen.',
          },
        ],
      },
      {
        id: 'hy-handeln',
        prompt: 'Die Messung bestätigt einen niedrigen Wert, Herr M. ist wach und kann schlucken. Was gilt in der Übung?',
        options: [
          {
            id: 'kh',
            text: 'Schnell wirkende Kohlenhydrate nach Stationsstandard geben und Fachpersonal einbeziehen',
            correct: true,
            explanation:
              'Richtig: Bei wachen Patienten, die sicher schlucken können, helfen schnell wirkende Kohlenhydrate nach Stationsstandard. Fachpersonal bleibt einbezogen und der Wert wird erneut kontrolliert.',
          },
          {
            id: 'nichts',
            text: 'Nichts geben, der Wert steigt von allein',
            correct: false,
            explanation:
              'Falsch: Ohne Gegenmaßnahme kann der Blutzucker weiter fallen. Nach Stationsstandard handeln und kontrollieren.',
          },
          {
            id: 'sport',
            text: 'Herrn M. zu Bewegung auffordern, damit der Kreislauf in Schwung kommt',
            correct: false,
            explanation:
              'Falsch: Bewegung verbraucht weiter Zucker und kann die Lage verschlechtern. Herr M. sollte sich setzen und Hilfe bekommen.',
          },
        ],
      },
      {
        id: 'hy-bewusstlos',
        prompt: 'Stell dir vor, Herr M. wäre bewusstlos. Was gilt dann?',
        options: [
          {
            id: 'notruf',
            text: '112 wählen, nichts in den Mund geben, stabile Seitenlage, Atmung beobachten',
            correct: true,
            explanation:
              'Richtig: Bei Bewusstlosigkeit niemals etwas in den Mund geben (Erstickungsgefahr). 112 wählen, stabile Seitenlage, Atmung beobachten, bis Hilfe da ist.',
          },
          {
            id: 'saft',
            text: 'Saft in den Mund geben',
            correct: false,
            explanation:
              'Falsch und gefährlich: Bewusstlose können nicht sicher schlucken – Flüssigkeit kann in die Lunge gelangen.',
          },
          {
            id: 'alleine',
            text: 'Ihn allein lassen und Hilfe im Nachbargebäude suchen',
            correct: false,
            explanation:
              'Falsch: Die Person nicht allein lassen. Notruf 112 wählen und bei ihr bleiben.',
          },
        ],
      },
    ],
    summary:
      'Merke: Hypo-Anzeichen erkennen (Schwitzen, Zittern, Heißhunger, Unruhe) → Blutzucker messen und Fachpersonal informieren → bei wachem Patienten nach Stationsstandard schnell wirkende Kohlenhydrate → erneut kontrollieren und dokumentieren. Bewusstlos: 112, nichts in den Mund, stabile Seitenlage.',
  },
  {
    id: 'fall-sturz',
    title: 'Sturz im Zimmer',
    emergencyGuideId: 'sturz',
    disclaimer: CASE_DISCLAIMER,
    situation:
      'Du betrittst das Zimmer und findest Frau S., 82 Jahre, auf dem Boden liegend. Sie ist ansprechbar, wirkt erschrocken und sagt, ihr rechtes Bein tue weh.',
    steps: [
      {
        id: 'st-erster-schritt',
        prompt: 'Was machst du zuerst?',
        options: [
          {
            id: 'ansprechen',
            text: 'Ruhig ansprechen, Ansprechbarkeit und Schmerzen prüfen, Hilfe holen',
            correct: true,
            explanation:
              'Richtig: Erst die Lage einschätzen: Ist die Person ansprechbar, wo tut es weh, gibt es sichtbare Verletzungen? Gleichzeitig Hilfe holen – nicht allein handeln.',
          },
          {
            id: 'hochziehen',
            text: 'Sie sofort an den Armen hochziehen',
            correct: false,
            explanation:
              'Falsch: Nach einem Sturz nie sofort hochziehen – mögliche Knochenbrüche könnten sich verschlimmern. Erst prüfen und Hilfe holen.',
          },
          {
            id: 'weitergehen',
            text: 'Weitergehen, sie steht sicher gleich selbst auf',
            correct: false,
            explanation:
              'Falsch: Eine gestürzte Person niemals allein lassen. Bleiben, beruhigen und Hilfe organisieren.',
          },
        ],
      },
      {
        id: 'st-bein',
        prompt: 'Frau S. hat starke Schmerzen im Bein und kann es kaum bewegen. Was gilt?',
        options: [
          {
            id: 'notruf',
            text: 'Bein nicht bewegen, 112 wählen bzw. Fachpersonal sofort rufen',
            correct: true,
            explanation:
              'Richtig: Starke Schmerzen und Bewegungseinschränkung können auf einen Bruch hinweisen. Das Bein ruhig lassen und sofort medizinische Hilfe holen.',
          },
          {
            id: 'bewegen',
            text: 'Das Bein vorsichtig durchbewegen, um zu testen, ob es gebrochen ist',
            correct: false,
            explanation:
              'Falsch: Ein möglicherweise gebrochenes Bein nicht bewegen oder testen – das kann Schmerzen und Schäden verschlimmern.',
          },
          {
            id: 'ins-bett',
            text: 'Sie zu zweit ins Bett tragen',
            correct: false,
            explanation:
              'Falsch: Bei Verdacht auf einen Bruch die Person nicht tragen oder bewegen. Hilfe abwarten und die Person warm halten.',
          },
        ],
      },
      {
        id: 'st-warten',
        prompt: 'Hilfe ist unterwegs. Wie betreust du Frau S. in der Zwischenzeit?',
        options: [
          {
            id: 'warm',
            text: 'Warm halten, beruhigen, Atmung und Bewusstsein beobachten',
            correct: true,
            explanation:
              'Richtig: Auf dem Boden kühlt man schnell aus – zudecken, beruhigend sprechen und auf Veränderungen achten (Atmung, Bewusstsein, Schmerzen).',
          },
          {
            id: 'alleine',
            text: 'Sie kurz allein lassen, um die Unterlagen zu holen',
            correct: false,
            explanation:
              'Falsch: Die Person nicht allein lassen. Unterlagen kann jemand anderes holen oder sie kommen später.',
          },
          {
            id: 'trinken',
            text: 'Viel Wasser zu trinken geben',
            correct: false,
            explanation:
              'Falsch: Bei möglicher Operation oder Verletzung lieber nichts zu essen oder zu trinken geben, bis Fachpersonal entscheidet.',
          },
        ],
      },
      {
        id: 'st-dokumentation',
        prompt: 'Frau S. wird versorgt. Was gehört danach dazu?',
        options: [
          {
            id: 'protokoll',
            text: 'Sturz dokumentieren (Sturzprotokoll): Wann, wie, welche Beschwerden',
            correct: true,
            explanation:
              'Richtig: Jeder Sturz wird dokumentiert – Zeitpunkt, Hergang, Beschwerden und Maßnahmen. Das hilft, Ursachen zu erkennen und weitere Stürze zu verhindern.',
          },
          {
            id: 'verschweigen',
            text: 'Nichts aufschreiben, es ist ja nichts Schlimmes passiert',
            correct: false,
            explanation:
              'Falsch: Auch scheinbar harmlose Stürze werden dokumentiert – Folgen können sich erst später zeigen.',
          },
          {
            id: 'schuld',
            text: 'Frau S. sagen, sie sei selbst schuld und müsse besser aufpassen',
            correct: false,
            explanation:
              'Falsch: Vorwürfe helfen nicht. Stattdessen Ursachen prüfen (z. B. Stolperfallen, Schwindel) und Sturzprophylaxe planen.',
          },
        ],
      },
    ],
    summary:
      'Merke: Nach einem Sturz nicht sofort hochziehen → Ansprechbarkeit und Verletzungen prüfen, Hilfe holen → bei starken Schmerzen/Bruchverdacht 112 und Gliedmaße ruhig lassen → warm halten und beobachten → Sturz dokumentieren und Ursachen prüfen.',
  },
  {
    id: 'fall-fieber',
    title: 'Fieber erkennen und reagieren',
    emergencyGuideId: 'fieber',
    disclaimer: CASE_DISCLAIMER,
    situation:
      'Herr B., 71 Jahre, wirkt matt, seine Stirn fühlt sich heiß an, er friert und möchte sich zudecken. Das Thermometer zeigt 39,2 °C.',
    steps: [
      {
        id: 'fi-bewerten',
        prompt: 'Wie bewertest du den Wert 39,2 °C?',
        options: [
          {
            id: 'fieber',
            text: 'Das ist Fieber – ab 38,5 °C spricht man von Fieber, 39,2 °C ist deutlich erhöht',
            correct: true,
            explanation:
              'Richtig: Als Fieber gilt eine Körpertemperatur ab etwa 38,5 °C (je nach Messort). 39,2 °C muss ernst genommen und gemeldet werden.',
          },
          {
            id: 'normal',
            text: 'Das ist normal, kein Grund zur Sorge',
            correct: false,
            explanation:
              'Falsch: Die normale Körpertemperatur liegt bei etwa 36,5–37,5 °C. 39,2 °C ist Fieber und braucht Aufmerksamkeit.',
          },
          {
            id: 'niedrig',
            text: 'Der Wert ist zu niedrig',
            correct: false,
            explanation:
              'Falsch: 39,2 °C ist erhöht, nicht niedrig. Von Untertemperatur spricht man erst deutlich unter 36 °C.',
          },
        ],
      },
      {
        id: 'fi-melden',
        prompt: 'Was ist der nächste Schritt?',
        options: [
          {
            id: 'melden',
            text: 'Weitere Vitalzeichen messen und Fachpersonal informieren',
            correct: true,
            explanation:
              'Richtig: Puls, Blutdruck, Atemfrequenz und Bewusstsein geben ein Gesamtbild. Fachpersonal entscheidet über das weitere Vorgehen nach Stationsstandard.',
          },
          {
            id: 'medikament',
            text: 'Selbst ein fiebersenkendes Medikament geben',
            correct: false,
            explanation:
              'Falsch: Medikamente nur nach Arztanordnung geben – niemals eigenständig. Fachpersonal informieren ist der richtige Weg.',
          },
          {
            id: 'eis',
            text: 'Herrn B. in kaltes Wasser legen',
            correct: false,
            explanation:
              'Falsch: Starke Abkühlung kann den Kreislauf belasten und ist keine Maßnahme für Auszubildende. Fachpersonal entscheidet über geeignete Maßnahmen.',
          },
        ],
      },
      {
        id: 'fi-betreuen',
        prompt: 'Wie betreust du Herrn B., während Fachpersonal das Vorgehen klärt?',
        options: [
          {
            id: 'fluessigkeit',
            text: 'Flüssigkeit anbieten (wenn erlaubt), Ruhe ermöglichen, beobachten',
            correct: true,
            explanation:
              'Richtig: Bei Fieber verliert der Körper Flüssigkeit. Getränke anbieten, wenn nichts dagegen spricht, Ruhe ermöglichen und den Zustand weiter beobachten.',
          },
          {
            id: 'sport',
            text: 'Ihn zu einem Spaziergang auffordern, damit das Fieber sinkt',
            correct: false,
            explanation:
              'Falsch: Bei Fieber braucht der Körper Ruhe. Anstrengung belastet den Kreislauf zusätzlich.',
          },
          {
            id: 'alleine',
            text: 'Ihn allein lassen und erst am Abend wieder nachsehen',
            correct: false,
            explanation:
              'Falsch: Fieber kann sich verändern – regelmäßige Kontrolle und Dokumentation gehören dazu.',
          },
        ],
      },
      {
        id: 'fi-warnzeichen',
        prompt: 'Welche Veränderung wäre ein Warnzeichen, bei dem du sofort Hilfe holen musst?',
        options: [
          {
            id: 'verwirrt',
            text: 'Herr B. wird verwirrt, sehr schläfrig oder bekommt Atemnot',
            correct: true,
            explanation:
              'Richtig: Verwirrtheit, starke Schläfrigkeit oder Atemnot bei Fieber sind Warnzeichen – sofort Fachpersonal rufen, im Notfall 112.',
          },
          {
            id: 'durst',
            text: 'Herr B. hat Durst und trinkt ein Glas Wasser',
            correct: false,
            explanation:
              'Falsch: Durst ist bei Fieber normal und Trinken ist gut. Warnzeichen sind z. B. Verwirrtheit, Atemnot oder Kreislaufprobleme.',
          },
          {
            id: 'schlafen',
            text: 'Herr B. schläft ruhig und atmet gleichmäßig',
            correct: false,
            explanation:
              'Falsch: Ruhiger Schlaf mit gleichmäßiger Atmung ist kein Warnzeichen – trotzdem weiter beobachten und kontrollieren.',
          },
        ],
      },
    ],
    summary:
      'Merke: Fieber ab etwa 38,5 °C ernst nehmen → Vitalzeichen messen und Fachpersonal informieren → Flüssigkeit anbieten (wenn erlaubt), Ruhe, beobachten → Warnzeichen (Verwirrtheit, Atemnot, Kreislaufprobleme) sofort melden, im Notfall 112. Medikamente nur nach Arztanordnung.',
  },
  {
    id: 'fall-atemnot',
    title: 'Atemnot – schnell richtig handeln',
    emergencyGuideId: 'atemnot',
    disclaimer: CASE_DISCLAIMER,
    situation:
      'Frau A., 69 Jahre, sitzt im Bett, atmet schnell und angestrengt und sagt: „Ich bekomme keine Luft.“ Sie wirkt ängstlich, ihre Lippen wirken leicht bläulich.',
    steps: [
      {
        id: 'at-erster-schritt',
        prompt: 'Was machst du zuerst?',
        options: [
          {
            id: 'hochlagern-notruf',
            text: 'Oberkörper hochlagern, sofort Hilfe rufen (Fachpersonal, im Notfall 112)',
            correct: true,
            explanation:
              'Richtig: Aufrechte Lagerung erleichtert die Atmung. Atemnot mit bläulichen Lippen ist ein Notfall – sofort Hilfe holen, im Zweifel 112.',
          },
          {
            id: 'flach',
            text: 'Frau A. flach hinlegen, damit sie sich entspannt',
            correct: false,
            explanation:
              'Falsch: Flach liegen macht die Atmung schwerer. Bei Atemnot den Oberkörper hochlagern.',
          },
          {
            id: 'abwarten',
            text: 'Abwarten, ob die Atmung von selbst ruhiger wird',
            correct: false,
            explanation:
              'Falsch: Atemnot kann sich schnell verschlimmern. Nicht abwarten – Hilfe holen und unterstützen.',
          },
        ],
      },
      {
        id: 'at-unterstuetzen',
        prompt: 'Hilfe ist unterwegs. Wie unterstützt du Frau A.?',
        options: [
          {
            id: 'lockern',
            text: 'Enge Kleidung lockern, ruhig bleiben, Frau A. beruhigen und Atmung beobachten',
            correct: true,
            explanation:
              'Richtig: Enge Kleidung am Hals/Brustkorb lockern, selbst ruhig bleiben (Angst verstärkt Atemnot) und die Atmung aufmerksam beobachten.',
          },
          {
            id: 'wasser',
            text: 'Viel Wasser zu trinken geben',
            correct: false,
            explanation:
              'Falsch: Bei Atemnot nichts zu trinken geben – Schlucken und Atmen gleichzeitig ist schwer und kann gefährlich werden.',
          },
          {
            id: 'alleine',
            text: 'Kurz den Raum verlassen, um frische Luft zu holen',
            correct: false,
            explanation:
              'Falsch: Die Person nicht allein lassen. Bei ihr bleiben, bis Hilfe da ist.',
          },
        ],
      },
      {
        id: 'at-verschlechterung',
        prompt: 'Frau A. wird schläfriger und die Atmung flacher. Was gilt?',
        options: [
          {
            id: 'notruf-sofort',
            text: 'Sofort 112 wählen (falls noch nicht geschehen) und Atmung engmaschig beobachten',
            correct: true,
            explanation:
              'Richtig: Schläfrigkeit und flache Atmung sind Warnzeichen für eine Verschlechterung. Notruf 112 und ständige Beobachtung sind jetzt entscheidend.',
          },
          {
            id: 'schlafen-lassen',
            text: 'Sie schlafen lassen, Ruhe tut ihr gut',
            correct: false,
            explanation:
              'Falsch: Schläfrigkeit bei Atemnot ist kein guter Schlaf, sondern ein Warnzeichen. Sofort Hilfe holen.',
          },
          {
            id: 'fenster',
            text: 'Nur das Fenster öffnen und weiter beobachten',
            correct: false,
            explanation:
              'Falsch: Frische Luft allein reicht nicht. Bei Verschlechterung zählt der Notruf 112 und die enge Beobachtung.',
          },
        ],
      },
      {
        id: 'at-dokumentation',
        prompt: 'Frau A. wird vom Rettungsdienst versorgt. Was gehört danach dazu?',
        options: [
          {
            id: 'dokumentieren',
            text: 'Verlauf dokumentieren: Beginn, Symptome, Maßnahmen, Übergabe',
            correct: true,
            explanation:
              'Richtig: Eine klare Dokumentation hilft dem Team und zeigt, was beobachtet und getan wurde.',
          },
          {
            id: 'nichts',
            text: 'Nichts – der Fall ist erledigt',
            correct: false,
            explanation:
              'Falsch: Dokumentation gehört zur Pflege dazu – auch nach einem Notfall.',
          },
          {
            id: 'diagnose',
            text: 'Selbst die Ursache der Atemnot diagnostizieren',
            correct: false,
            explanation:
              'Falsch: Die Diagnose stellt medizinisches Fachpersonal. Du dokumentierst Beobachtungen und Maßnahmen.',
          },
        ],
      },
    ],
    summary:
      'Merke: Bei Atemnot Oberkörper hochlagern → sofort Hilfe holen (im Notfall 112) → enge Kleidung lockern, beruhigen, Atmung beobachten → bei Schläfrigkeit/flacher Atmung sofort 112 → Verlauf dokumentieren.',
  },
  {
    id: 'fall-blutung',
    title: 'Starke Blutung stillen',
    emergencyGuideId: 'blutung',
    disclaimer: CASE_DISCLAIMER,
    situation:
      'Herr D., 55 Jahre, hat sich in der Küche tief in den Unterarm geschnitten. Die Wunde blutet stark, das Blut läuft über seinen Arm. Er ist wach und ängstlich.',
    steps: [
      {
        id: 'bl-erster-schritt',
        prompt: 'Was machst du zuerst?',
        options: [
          {
            id: 'druck',
            text: 'Handschuhe anziehen und mit sterilem Verband Druck auf die Wunde ausüben',
            correct: true,
            explanation:
              'Richtig: Druck stoppt die Blutung am wirksamsten. Handschuhe schützen dich und den Patienten. Mit sauberem/sterilem Material fest auf die Wunde drücken.',
          },
          {
            id: 'wasser',
            text: 'Die Wunde lange unter Wasser ausspülen',
            correct: false,
            explanation:
              'Falsch: Bei starker Blutung zählt zuerst der Druck. Ausspülen verzögert die Blutstillung und kann den Blutverlust vergrößern.',
          },
          {
            id: 'abwarten',
            text: 'Abwarten, ob die Blutung von selbst aufhört',
            correct: false,
            explanation:
              'Falsch: Starke Blutungen hören oft nicht von selbst auf und können gefährlich werden. Sofort Druck ausüben und Hilfe holen.',
          },
        ],
      },
      {
        id: 'bl-notruf',
        prompt: 'Die Blutung ist stark. Was gehört außerdem sofort dazu?',
        options: [
          {
            id: 'notruf-hoch',
            text: '112 wählen (oder rufen lassen) und den Arm hochlagern',
            correct: true,
            explanation:
              'Richtig: Bei starker Blutung Notruf 112. Den verletzten Arm hochlagern – das verringert den Blutfluss in die Wunde. Druck dabei weiter aufrechterhalten.',
          },
          {
            id: 'tiefer',
            text: 'Den Arm nach unten hängen lassen',
            correct: false,
            explanation:
              'Falsch: Ein herunterhängender Arm verstärkt die Blutung. Hochlagern hilft, den Blutfluss zu verringern.',
          },
          {
            id: 'alleine',
            text: 'Herrn D. allein lassen und selbst zum Telefon im anderen Raum gehen',
            correct: false,
            explanation:
              'Falsch: Druck aufrechterhalten und Hilfe rufen lassen oder laut rufen – die Person nicht allein lassen.',
          },
        ],
      },
      {
        id: 'bl-durchblutet',
        prompt: 'Der Verband ist durchgeblutet. Was machst du?',
        options: [
          {
            id: 'drauflegen',
            text: 'Weiteres Material auf den Verband legen und weiter drücken',
            correct: true,
            explanation:
              'Richtig: Den durchgebluteten Verband nicht abnehmen (das würde die beginnende Blutgerinnung stören), sondern weiteres Material darauflegen und weiter Druck ausüben.',
          },
          {
            id: 'abnehmen',
            text: 'Den Verband abnehmen und neu anlegen',
            correct: false,
            explanation:
              'Falsch: Abnehmen kann die Blutung wieder verstärken. Material darauflegen und Druck aufrechterhalten.',
          },
          {
            id: 'lockern',
            text: 'Den Verband lockern, damit das Blut besser fließt',
            correct: false,
            explanation:
              'Falsch: Lockern verstärkt die Blutung. Ziel ist Druck, bis die Blutung steht und Hilfe da ist.',
          },
        ],
      },
      {
        id: 'bl-kreislauf',
        prompt: 'Herr D. wird blass und ihm wird schwindelig. Was bedeutet das und was tust du?',
        options: [
          {
            id: 'schock',
            text: 'Mögliche Kreislaufreaktion: hinlegen lassen (Beine erhöht, wenn möglich), warm halten, Notruf ist unterwegs, beobachten',
            correct: true,
            explanation:
              'Richtig: Blässe und Schwindel können Zeichen eines Kreislaufschocks durch Blutverlust sein. Hinlegen, warm halten, Bewusstsein und Atmung beobachten, bis der Rettungsdienst da ist.',
          },
          {
            id: 'aufstehen',
            text: 'Ihn aufstehen und herumlaufen lassen',
            correct: false,
            explanation:
              'Falsch: Aufstehen kann zu Kreislaufkollaps und Sturz führen. Hinlegen lassen und beobachten.',
          },
          {
            id: 'trinken',
            text: 'Viel Wasser zu trinken geben',
            correct: false,
            explanation:
              'Falsch: Bei möglicher Operation und Kreislaufproblemen nichts zu essen oder zu trinken geben, bis Fachpersonal entscheidet.',
          },
        ],
      },
    ],
    summary:
      'Merke: Handschuhe an, Druck auf die Wunde → 112 und Arm hochlagern → durchgebluteten Verband nicht abnehmen, Material darauflegen → bei Blässe/Schwindel hinlegen, warm halten und beobachten.',
  },
];

function findCase(caseId: string): TrainingCase | undefined {
  return CASES.find((c) => c.id === caseId);
}

/** Übersicht aller Übungsfälle. */
export function caseList(): CaseSummaryInfo[] {
  return CASES.map((c) => ({
    id: c.id,
    title: c.title,
    emergencyGuideId: c.emergencyGuideId,
    stepCount: c.steps.length,
  }));
}

/** Ein Fall mit allen Schritten (undefined, wenn es ihn nicht gibt). */
export function getCase(id: string): TrainingCase | undefined {
  const found = findCase(id);
  if (!found) return undefined;
  return {
    ...found,
    steps: found.steps.map((s) => ({ ...s, options: s.options.map((o) => ({ ...o })) })),
  };
}

/**
 * Beantwortet einen Schritt: richtig/falsch plus ehrliche Erklärung
 * und der nächste Schritt. Unbekannter Fall/Schritt/Option → null.
 */
export function answerCaseStep(caseId: string, stepIndex: number, optionId: string): StepAnswerResult | null {
  const trainingCase = findCase(caseId);
  if (!trainingCase) return null;
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= trainingCase.steps.length) return null;
  const step = trainingCase.steps[stepIndex];
  const option = step.options.find((o) => o.id === optionId);
  if (!option) return null;
  const isLast = stepIndex === trainingCase.steps.length - 1;
  return {
    correct: option.correct,
    explanation: option.explanation,
    nextStepIndex: isLast ? null : stepIndex + 1,
    isLast,
    emergencyHint: EMERGENCY_HINT,
  };
}

/**
 * Auswertung eines Falls: Wie viele Schritte waren richtig?
 * „answers“ enthält je Schritt die gewählte Option-ID.
 * Bestanden ab 70 % – ehrlich: Das ist nur ein Übungs-Ergebnis.
 */
export function caseResult(caseId: string, answers: string[]): CaseResult | null {
  const trainingCase = findCase(caseId);
  if (!trainingCase) return null;
  const feedback: CaseResultFeedback[] = [];
  let correctCount = 0;
  trainingCase.steps.forEach((step, i) => {
    const chosen = step.options.find((o) => o.id === answers?.[i]);
    const correctOption = step.options.find((o) => o.correct);
    const correct = chosen?.correct === true;
    if (correct) correctCount++;
    feedback.push({
      stepIndex: i,
      correct,
      explanation: chosen ? chosen.explanation : 'Keine Antwort gegeben. Lies die richtige Lösung und versuche den Fall noch einmal.',
      correctOptionText: correctOption ? correctOption.text : '',
    });
  });
  const total = trainingCase.steps.length;
  const percent = total === 0 ? 0 : Math.round((correctCount / total) * 100);
  return {
    caseId: trainingCase.id,
    correctCount,
    total,
    percent,
    passed: percent >= 70,
    feedback,
    summary: trainingCase.summary,
    note: `${CASE_DISCLAIMER} Passende Notfall-Anleitung in Jarvis: „${trainingCase.emergencyGuideId}“.`,
  };
}
