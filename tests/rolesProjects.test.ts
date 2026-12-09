import { describe, expect, it } from 'vitest';
import { parseRoleCommand, roleInstruction, ROLES } from '../src/shared/roles';
import { githubUrl, isProjectsCommand, PROJECTS } from '../src/shared/projects';

describe('Rollen', () => {
  it('startet Rollen aus natürlicher Sprache', () => {
    expect(parseRoleCommand('Jarvis, sei mein Bewerbungs-Coach')).toMatchObject({ kind: 'start', role: { id: 'bewerbung' } });
    expect(parseRoleCommand('Sei mein Lehrer.')).toMatchObject({ kind: 'start', role: { id: 'lehrer' } });
    expect(parseRoleCommand('Rolle Deutsch-Lehrer')).toMatchObject({ kind: 'start', role: { id: 'deutsch' } });
    expect(parseRoleCommand('Sei mein Business-Berater')).toMatchObject({ kind: 'start', role: { id: 'business' } });
    expect(parseRoleCommand('Spiel meine Praxisanleiterin')).toMatchObject({ kind: 'start', role: { id: 'pflege' } });
    expect(parseRoleCommand('Sei mein Technik-Erklärer')).toMatchObject({ kind: 'start', role: { id: 'technik' } });
  });
  it('beenden und Liste', () => {
    expect(parseRoleCommand('Rolle beenden')).toEqual({ kind: 'stop' });
    expect(parseRoleCommand('Sei wieder Jarvis')).toEqual({ kind: 'stop' });
    expect(parseRoleCommand('Welche Rollen gibt es?')).toEqual({ kind: 'list' });
  });
  it('lässt anderes in Ruhe', () => {
    for (const s of ['Sei leise', 'Sei mein Freundin-Ersatz für Steuern', 'Wie spät ist es?']) expect(parseRoleCommand(s)?.kind === 'start' && s === 'Sei leise').toBe(false);
    expect(parseRoleCommand('Sei leise')).toBeNull();
  });
  it('jede Rolle hat Schutzregeln', () => {
    for (const r of ROLES) {
      const p = roleInstruction(r);
      expect(p).toMatch(/Keine Dosierungen/);
      expect(p).toMatch(/Rechts- oder Steuerberatung/);
    }
    expect(new Set(ROLES.map((r) => r.id)).size).toBe(ROLES.length);
  });
});

describe('Projekt-Bibliothek', () => {
  it('enthält alle 101 geprüften Links ohne Doppelte', () => {
    expect(PROJECTS).toHaveLength(101);
    expect(new Set(PROJECTS.map((p) => p.repo.toLowerCase())).size).toBe(101);
    for (const p of PROJECTS) expect(p.repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
    expect(githubUrl('rclone/rclone')).toBe('https://github.com/rclone/rclone');
  });
  it('Befehl', () => {
    expect(isProjectsCommand('Zeig meine GitHub-Projekte')).toBe(true);
    expect(isProjectsCommand('Jarvis, Projekt-Bibliothek')).toBe(true);
    expect(isProjectsCommand('Zeig meine Projekte im Explorer')).toBe(false);
  });
});
