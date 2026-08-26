<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;
use Bga\Games\cuttle\States\PlayerForcedDiscard;

class NextForceDiscard extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 91,
            type: StateType::GAME
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): string
    {
        $playerId = (int)$this->game->getActivePlayerId();
        $this->game->giveExtraTime($playerId);

        $this->game->stateGlobalsSet('next_turn_player', $this->game->getPlayerAfter($playerId));
        $discardTargetPlayer =  $this->game->stateGlobalsGet('discard_target_player');
        $this->game->stateGlobalsDelete('discard_target_player');

        if ($discardTargetPlayer === null) {
            throw new \RuntimeException('Missing discard_target_player in state nextForceDiscard');
        }

        $this->game->stateChangeActivePlayer($discardTargetPlayer);
        return PlayerForcedDiscard::class;
    }
}
