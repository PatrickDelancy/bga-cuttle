<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;

class EndRound extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 93,
            type: StateType::GAME,
            name: 'endRound',
            updateGameProgression: true,
            transitions: [
                'newRound' => 94,
                'endGame' => 99
            ]
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): void
    {
        $this->game->stEndRound();
    }
}
