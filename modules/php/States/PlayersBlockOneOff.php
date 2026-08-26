<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\Games\cuttle\Game;

class PlayersBlockOneOff extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 11,
            type: StateType::MULTIPLE_ACTIVE_PLAYER,
            name: 'playersBlockOneOff',
            description: clienttranslate('Players may block one-off effect'),
            descriptionMyTurn: clienttranslate('${actingPlayerName} is playing a one-off effect, ${you} may block or allow it'),
            transitions: [
                'complete' => 12,
            ]
        );
    }

    public function getArgs(): array
    {
        $actions = $this->game->stateGlobalsGet('blockable_action_queue', []);
        $actingPlayerName = '';
        foreach ($actions as &$action) {
            if (isset($action['cardId']))
            $action['card'] = $this->game->stateGetCardById($action['cardId']);

            $actingPlayerName = $this->game->getPlayerNameById($action['activePlayerId']);
        }
        return [
            'blockableActions' => $actions,
            'actingPlayerName' => $actingPlayerName,
        ];
    }

    public function onEnteringState(): void
    {
        $actions = $this->game->stateGlobalsGet('blockable_action_queue', []);
        $lastAction = $actions[count($actions) - 1] ?? null;
        $activePlayerId = (int)($lastAction['activePlayerId'] ?? $this->game->getActivePlayerId());
        $playerIdsThatCanBlock = $this->game->playerIdsThatCanBlockEffect($activePlayerId, null);

        if (count($playerIdsThatCanBlock) > 0) {
            $this->game->stateSetPlayersMultiactive($playerIdsThatCanBlock, 'complete', true);
        } else {
            $this->game->stateSetAllPlayersNonMultiactive('complete');
        }
    }

    #[PossibleAction]
    public function actBlockOneOff(int $cardId, int $currentPlayerId): string
    {
        return $this->game->actBlockOneOff($cardId);
    }

    #[PossibleAction]
    public function actAllowOneOff(int $currentPlayerId): string
    {
        return $this->game->actAllowOneOff();
    }

    public function zombie(int $playerId): string
    {
        // Default zombie action: allow the effect
        return $this->actAllowOneOff($playerId);
    }
}
