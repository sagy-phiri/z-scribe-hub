export function remainingQuestionSlots(target: number, reserved: number): number {
  return Math.max(0, Math.floor(target) - Math.max(0, reserved));
}

export function boundedQuestionChain<T>(questions: T[], remaining: number): T[] {
  return questions.slice(0, Math.max(0, Math.floor(remaining)));
}