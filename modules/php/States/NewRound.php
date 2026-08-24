<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;

class NewRound extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 94,
            type: StateType::GAME,
            name: 'newRound',
            updateGameProgression: true,
            transitions: ['' => 10]
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): void
    {
        $this->game->stNewRound();
    }
}
