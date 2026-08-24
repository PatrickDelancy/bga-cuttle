<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;

class CompleteBlockableEffect extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 12,
            type: StateType::GAME,
            name: 'completeBlockableEffect',
            transitions: [
                'playFromStaging' => 20,
                'forceDiscard' => 91,
                'endTurn' => 95
            ]
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): void
    {
        $this->game->stCompleteBlockableEffect();
    }
}
