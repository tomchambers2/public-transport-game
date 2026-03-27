import { GameState } from '../transport/types';
import { tickGameState } from '../transport/Network';
import { triggerRandomEvent, PoliticalEvent } from '../politics/Events';

export class GameClock {
  private state: GameState;
  private tickAccumulator = 0;
  private tickInterval = 2000; // ms per game tick at 1x speed
  private onTick: (result: { revenue: number; costs: number; passengers: number }) => void;
  private onEvent: (event: PoliticalEvent) => void;
  private lastMonth: number;

  constructor(
    state: GameState,
    onTick: (result: { revenue: number; costs: number; passengers: number }) => void,
    onEvent: (event: PoliticalEvent) => void
  ) {
    this.state = state;
    this.onTick = onTick;
    this.onEvent = onEvent;
    this.lastMonth = state.month;
  }

  update(delta: number): void {
    if (this.state.speed === 0) return;

    this.tickAccumulator += delta * this.state.speed;

    while (this.tickAccumulator >= this.tickInterval) {
      this.tickAccumulator -= this.tickInterval;
      const result = tickGameState(this.state);
      this.onTick(result);

      // Check for new month -> possible event
      if (this.state.month !== this.lastMonth) {
        this.lastMonth = this.state.month;
        const event = triggerRandomEvent(this.state);
        if (event) {
          this.state.speed = 0; // Pause for event
          this.onEvent(event);
        }
      }
    }
  }

  getDateString(): string {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    return `Week ${this.state.week} - ${months[this.state.month - 1]} ${this.state.year}`;
  }
}
