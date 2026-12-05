/**
 * Tests for a project's work report.
 *
 * Real temp directories: the report is derived from disk, so the disk is the fixture.
 */
import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { buildProjectLayers } from '../specs.ts';
import { createProject, getProjectPath } from '../storage.ts';

let tempDir: string;
let workspaceRoot: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'project-specs-'));
  workspaceRoot = join(tempDir, 'workspace');
});

afterEach(() => {
  if (tempDir && existsSync(tempDir)) {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

describe('buildProjectLayers', () => {
  it('is empty for a project nothing has been written into', () => {
    const { slug } = createProject(workspaceRoot, { name: 'Cart' });
    const report = buildProjectLayers(workspaceRoot, slug);

    expect(report.goal).toBeNull();
    expect(report.entry).toBeNull();
    expect(report.specs).toEqual([]);
    expect(report.files).toEqual([]);
    expect(report.brokenLinkNotices).toEqual([]);
    expect(report.dir).toBe(getProjectPath(workspaceRoot, slug));
  });

  it('reads a project folder the way the workbench reads a folder', () => {
    const { slug } = createProject(workspaceRoot, { name: 'Cart' });
    const dir = getProjectPath(workspaceRoot, slug);

    writeFileSync(join(dir, 'spec.md'), '# Cart\n\nThe index.\n');
    writeFileSync(join(dir, 'cart.spec.md'), '# Cart total\n\nRounds half up.\n');
    mkdirSync(join(dir, 'docs'), { recursive: true });
    writeFileSync(join(dir, 'docs', 'flows.spec.md'), '# Checkout flows\n');

    const report = buildProjectLayers(workspaceRoot, slug);

    // The entry is the specification's first row whether or not it states anything.
    expect(report.entry?.name).toBe('spec.md');
    // Each spec is one file; its folder-relative path is its identity, and its title is its own
    // first heading.
    expect(report.specs).toEqual([
      { file: 'cart.spec.md', title: 'Cart total' },
      { file: 'docs/flows.spec.md', title: 'Checkout flows' },
    ]);
    expect(report.files).toEqual([]);
  });

  it('leaves out the app-owned names and says which links point at nothing', () => {
    const { slug } = createProject(workspaceRoot, { name: 'Cart' });
    const dir = getProjectPath(workspaceRoot, slug);

    mkdirSync(join(dir, 'assets'), { recursive: true });
    writeFileSync(join(dir, 'assets', 'wireframe.png'), 'not really a png');
    writeFileSync(join(dir, 'notes.txt'), 'something the author put there');
    writeFileSync(
      join(dir, 'spec.md'),
      '# Cart\n\nSee [the total](cart.spec.md) and [the missing one](gone.spec.md).\n',
    );
    writeFileSync(join(dir, 'cart.spec.md'), '# Cart total\n');

    const report = buildProjectLayers(workspaceRoot, slug);

    // `config.json`, `MEMORY.md` and `assets/` are the app's, and the assets are named by the
    // Assets tab already; what is left is what the author put at the root as material.
    expect(report.files.map((file) => file.name)).toEqual(['notes.txt']);
    // A link that resolves is not a blocker; the one that resolves to nothing is.
    expect(report.unresolved.brokenLinks).toEqual([
      { from: 'spec.md', target: 'gone.spec.md' },
    ]);
    expect(report.brokenLinkNotices).toHaveLength(1);
  });

  // A plan is execution, not a project layer: a `*.plan.md` a person keeps in the project folder
  // is material, and the report names no plan of its own.
  it('treats a plan file in the project folder as material', () => {
    const { slug } = createProject(workspaceRoot, { name: 'Cart' });
    const dir = getProjectPath(workspaceRoot, slug);

    writeFileSync(join(dir, 'cart.spec.md'), '# Cart total\n');
    writeFileSync(join(dir, 'cart.plan.md'), '# How the total is computed\n');

    const report = buildProjectLayers(workspaceRoot, slug);

    expect(report.specs).toEqual([
      { file: 'cart.spec.md', title: 'Cart total' },
    ]);
    expect(report.files.map((file) => file.name)).toEqual(['cart.plan.md']);
  });

  // A spec in a subfolder keeps its folder in its identity; there is no second layer to pair it
  // with any more.
  it('reads a spec in a subfolder by its folder-relative path', () => {
    const { slug } = createProject(workspaceRoot, { name: 'Cart' });
    const dir = getProjectPath(workspaceRoot, slug);

    mkdirSync(join(dir, 'docs'), { recursive: true });
    writeFileSync(join(dir, 'docs', 'cart.spec.md'), '# Cart total\n');

    const report = buildProjectLayers(workspaceRoot, slug);

    expect(report.specs).toEqual([
      { file: 'docs/cart.spec.md', title: 'Cart total' },
    ]);
  });

  // The goal is the root `goal.md`, read as its own layer — not as material, and not as a spec.
  it('reads the root goal.md as the goal, out of the material and the specs', () => {
    const { slug } = createProject(workspaceRoot, { name: 'Cart' });
    const dir = getProjectPath(workspaceRoot, slug);

    writeFileSync(join(dir, 'goal.md'), '# Why the cart exists\n');
    writeFileSync(join(dir, 'cart.spec.md'), '# Cart total\n');

    const report = buildProjectLayers(workspaceRoot, slug);

    expect(report.goal?.file.name).toBe('goal.md');
    expect(report.goal?.title).toBe('Why the cart exists');
    expect(report.specs.map((spec) => spec.file)).toEqual(['cart.spec.md']);
    expect(report.files).toEqual([]);
  });
});
