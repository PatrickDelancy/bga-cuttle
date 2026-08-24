<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;

class NextFinishForcedDiscard extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 92,
            type: StateType::GAME,
            name: 'nextFinishForcedDiscard',
            transitions: ['' => 10]
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): void
    {
        $nextPlayerId = $this->game->stateGlobalsGet('next_turn_player', null);
        $this->game->stateGlobalsDelete('next_turn_player');

        if ($nextPlayerId === null) {
            throw new \RuntimeException('Missing next_turn_player in state nextFinishForcedDiscard');
        }

        $this->game->stateChangeActivePlayer($nextPlayerId);
        $this->game->stateNextState("");
    }
}
