import type { Ball } from '../api';
import { ballKind, ballMark, ballWords } from '../cricket';

export function BallMark({ ball, size = 'md' }: { ball: Ball; size?: 'sm' | 'md' }) {
  return (
    <span className={`ball ball-${ballKind(ball)} ball-${size}`} aria-label={ballWords(ball)}>
      {ballMark(ball)}
    </span>
  );
}
