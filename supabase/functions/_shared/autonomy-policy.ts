export type AutonomousKind = 'questions' | 'summaries' | 'videos' | 'diagrams';
export function autonomousAllowed(settings: Record<string, unknown> | null, kind: AutonomousKind) {
  const flags = { questions: 'auto_question_generation_enabled', summaries: 'auto_summary_generation_enabled', videos: 'auto_video_generation_enabled', diagrams: 'auto_diagram_generation_enabled' };
  return settings?.ai_enabled === true && settings.autonomous_generation_enabled === true && settings[flags[kind]] === true;
}