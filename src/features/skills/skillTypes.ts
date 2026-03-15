/**
 * 스킬 타입 정의 — OpenClaw SKILL.md 패턴 Jarvis 이식
 */

export interface SkillDefinition {
  /** 스킬 고유 ID (폴더명) */
  id: string;
  /** 스킬 이름 */
  name: string;
  /** 스킬 설명 */
  description: string;
  /** 이 스킬이 사용하는 도구 목록 */
  tools: string[];
  /** 트리거 키워드 (이 키워드가 포함되면 스킬 활성화) */
  trigger: string[];
  /** 스킬 본문 (Markdown — 시스템 프롬프트에 주입) */
  body: string;
  /** 원본 파일 경로 */
  source: string;
}
