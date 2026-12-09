// 0.42: Weitere echte Piper-Stimmen (Aufnahmen echter Sprecher, kostenlos, offline).
// Quelle: offizielles Verzeichnis https://huggingface.co/rhasspy/piper-voices (voices.json, Stand 28.11.2026).
// Heruntergeladen wird nur nach Klick + Bestätigung des Inhabers; jede Datei wird per MD5 geprüft.
// Hörproben (kleine MP3) kommen von der offiziellen Beispielseite – vor dem Download anhörbar.

export interface PiperCatalogVoice {
  id: string;
  path: string;
  bytes: number;
  md5: string;
  jsonMd5: string;
  speakers: number;
}

export const PIPER_CATALOG: PiperCatalogVoice[] = [
  { id: 'de_DE-thorsten-high', path: 'de/de_DE/thorsten/high/de_DE-thorsten-high.onnx', bytes: 113895201, md5: '256505fe58fb8b9d6ed78b83f6b8a9d2', jsonMd5: 'e81686e00a9d825e2488ead660bec6fd', speakers: 1 },
  { id: 'de_DE-thorsten_emotional-medium', path: 'de/de_DE/thorsten_emotional/medium/de_DE-thorsten_emotional-medium.onnx', bytes: 76745905, md5: '7cc67d24d9d0b34d7a4f6224d16236b9', jsonMd5: '1abac7e46522f774217c170da222f2a6', speakers: 8 },
  { id: 'de_DE-kerstin-medium', path: 'de/de_DE/kerstin/medium/de_DE-kerstin-medium.onnx', bytes: 63221984, md5: '0013e471e4790f35b89d140b7fec8706', jsonMd5: '4492edc7e2a3d45887c981ccd9e0629a', speakers: 1 },
  { id: 'de_DE-karlsson-low', path: 'de/de_DE/karlsson/low/de_DE-karlsson-low.onnx', bytes: 63104526, md5: 'c94b5b8e8c7147b4b2c4a19ca5a3c41b', jsonMd5: '34efeb531752d0a71ef52eb46600d7bd', speakers: 1 },
  { id: 'de_DE-pavoque-low', path: 'de/de_DE/pavoque/low/de_DE-pavoque-low.onnx', bytes: 63104526, md5: 'bc37dccbad87fd65c8501c412c0c31ca', jsonMd5: '424d4f2132ea6d9b7c92f8a19e752ca3', speakers: 1 },
  { id: 'de_DE-ramona-low', path: 'de/de_DE/ramona/low/de_DE-ramona-low.onnx', bytes: 63104526, md5: 'b4aaf3673170a0d96519cdc992c23fda', jsonMd5: 'd61011961f01f349331b1a1b1b0ca58a', speakers: 1 },
  { id: 'en_GB-alan-medium', path: 'en/en_GB/alan/medium/en_GB-alan-medium.onnx', bytes: 63201294, md5: '8f6b35eeb8ef6269021c6cb6d2414c9b', jsonMd5: 'b11d9afd0a8f5372c42a52fbd6e021d4', speakers: 1 },
  { id: 'en_GB-northern_english_male-medium', path: 'en/en_GB/northern_english_male/medium/en_GB-northern_english_male-medium.onnx', bytes: 63221984, md5: '5152be2967f911533402a4e24e85e9c4', jsonMd5: '470972d40802786926ab59a65caab3ee', speakers: 1 },
  { id: 'en_GB-cori-high', path: 'en/en_GB/cori/high/en_GB-cori-high.onnx', bytes: 114219352, md5: '3474a80133d9a03e6870d2ac42c18806', jsonMd5: '0f7d42e77a99193006aa34a34442f5e0', speakers: 1 },
  { id: 'en_GB-alba-medium', path: 'en/en_GB/alba/medium/en_GB-alba-medium.onnx', bytes: 63221984, md5: 'b802b4229cf62bb98d53a617dfd8fd4c', jsonMd5: '10d5edf2d4fea5090f54f6822f6d3087', speakers: 1 },
  { id: 'en_GB-jenny_dioco-medium', path: 'en/en_GB/jenny_dioco/medium/en_GB-jenny_dioco-medium.onnx', bytes: 63221984, md5: '4c0a813acbca7eaf6bf3fd9cb082e2e5', jsonMd5: '66e5de2f8b102b912b76e4cff8a0e7a6', speakers: 1 },
  // 0.67: Persisch (voices.json, Stand 05.12.2026)
  { id: 'fa_IR-amir-medium', path: 'fa/fa_IR/amir/medium/fa_IR-amir-medium.onnx', bytes: 63221984, md5: '0cfeb811a08d52261882ee03f3f1d6e8', jsonMd5: 'de12ba86fefd33427a4780dd25d9a653', speakers: 1 }
];

/** Gültige Stimm-Kennung (schützt vor Pfaden wie „..\\..\\x“) */
export const PIPER_ID_RE = /^[a-z]{2}_[A-Z]{2}-[a-z0-9_]+-(x_low|low|medium|high)$/;

export const catalogEntry = (id: string) => PIPER_CATALOG.find((v) => v.id === id) ?? null;

const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
export const voiceFileUrl = (v: PiperCatalogVoice) => HF + v.path;
export const voiceJsonUrl = (v: PiperCatalogVoice) => HF + v.path + '.json';

/** Offizielle Hörprobe: …/samples/de/de_DE/thorsten/high/speaker_0.mp3 */
export function sampleUrl(v: PiperCatalogVoice): string {
  const dir = v.path.slice(0, v.path.lastIndexOf('/'));
  return `https://rhasspy.github.io/piper-samples/samples/${dir}/speaker_0.mp3`;
}

/** „63 MB“ */
export const sizeText = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

/** Nur diese Adressen darf der Hauptprozess für Stimmen laden */
export function isPiperDownloadUrl(url: string): boolean {
  return PIPER_CATALOG.some((v) => url === voiceFileUrl(v) || url === voiceJsonUrl(v) || url === sampleUrl(v));
}
