/**
 * skillLoader.ts — 파일 기반 스킬 로더
 * 
 * OpenClaw의 skills/<name>/SKILL.md 패턴을 Jarvis에 이식.
 * Vite의 import.meta.glob을 사용하여 빌드 타임에 Markdown을 번들에 포함.
 * 
 * 사용법:
 * 1. skills/<이름>/SKILL.md 파일 생성
 * 2. YAML frontmatter에 name, description, tools, trigger 정의
 * 3. 앱 시작 시 자동 로드 → 시스템 프롬프트에 주입
 */

import { SkillDefinition } from './skillTypes';

// ========================================
// Vite glob import: skills/**/SKILL.md 파일을 빌드 타임에 수집
// ========================================
const skillModules = (import.meta as any).glob(
  '/skills/**/SKILL.md',
  { query: '?raw', import: 'default', eager: true }
) as Record<string, string>;

/**
 * YAML frontmatter 파싱 (간이 구현 — 외부 의존성 없음)
 */
function parseFrontmatter(content: string): { meta: Record<string, any>; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: content };

  const meta: Record<string, any> = {};
  const lines = match[1].split(/\r?\n/);
  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const key = line.slice(0, colonIdx).trim();
    let value: any = line.slice(colonIdx + 1).trim();
    // 배열 파싱: [item1, item2]
    if (value.startsWith('[') && value.endsWith(']')) {
      value = value.slice(1, -1).split(',').map((s: string) => s.trim());
    }
    meta[key] = value;
  }

  return { meta, body: match[2].trim() };
}

/**
 * 모든 스킬을 로드하여 반환
 */
export function loadSkills(): SkillDefinition[] {
  const skills: SkillDefinition[] = [];

  for (const [path, rawContent] of Object.entries(skillModules)) {
    try {
      const { meta, body } = parseFrontmatter(rawContent as string);

      // 폴더명에서 ID 추출: /skills/web-research/SKILL.md → web-research
      const pathParts = path.split('/');
      const id = pathParts[pathParts.length - 2] || 'unknown';

      const skill: SkillDefinition = {
        id,
        name: meta.name || id,
        description: meta.description || '',
        tools: Array.isArray(meta.tools) ? meta.tools : [],
        trigger: Array.isArray(meta.trigger) ? meta.trigger : [],
        body,
        source: path,
      };

      skills.push(skill);
      console.log(`[SkillLoader] ✅ 스킬 로드: "${skill.name}" (${skill.trigger.length}개 트리거)`);
    } catch (err) {
      console.warn(`[SkillLoader] ❌ 스킬 로드 실패: ${path}`, err);
    }
  }

  console.log(`[SkillLoader] 총 ${skills.length}개 스킬 로드 완료`);
  return skills;
}

/**
 * 입력 텍스트에 매칭되는 스킬들을 찾아 반환
 */
export function matchSkills(input: string, skills: SkillDefinition[]): SkillDefinition[] {
  const inputLower = input.toLowerCase();
  return skills.filter(skill =>
    skill.trigger.some(t => inputLower.includes(t.toLowerCase()))
  );
}

/**
 * 매칭된 스킬들을 시스템 프롬프트 블록으로 변환
 */
export function buildSkillPrompt(matchedSkills: SkillDefinition[]): string {
  if (matchedSkills.length === 0) return '';

  const blocks = matchedSkills.map(skill =>
    `### 스킬: ${skill.name}\n${skill.description}\n\n${skill.body}`
  );

  return `\n\n--- 활성화된 스킬 ---\n${blocks.join('\n\n')}`;
}
