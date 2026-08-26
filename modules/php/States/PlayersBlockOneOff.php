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
            description: clienttranslate('${otherplayer} is playing a one-off effect; other players may block or allow it'),
            descriptionMyTurn: clienttranslate('${you} may block or allow this effect')
        );
    }

    public function getArgs(): array
    {
        $actions = $this->game->stateGlobalsGet('blockable_action_queue', []);
        $actingPlayerName = '';
        $actingPlayerId = null;
        foreach ($actions as &$action) {
            if (isset($action['cardId']))
            $action['card'] = $this->game->stateGetCardById($action['cardId']);

            $actingPlayerId = $action['activePlayerId'];
            $actingPlayerName = $this->game->getPlayerNameById($action['activePlayerId']);
        }
        return [
            'blockableActions' => $actions,
            'actingPlayerId' => $actingPlayerId,
            'actingPlayerName' => $actingPlayerName,
            'otherplayer_id' => $actingPlayerId,
            'otherplayer' => $actingPlayerName,
        ];
    }

    public function onEnteringState(): void
    {
        $actions = $this->game->stateGlobalsGet('blockable_action_queue', []);
        if (count($actions) === 0) {
            throw new \RuntimeException('Missing blockable_action_queue in playersBlockOneOff');
        }

        $lastAction = $actions[count($actions) - 1] ?? null;
        $activePlayerId = (int)($lastAction['activePlayerId'] ?? $this->game->getActivePlayerId());
        $playerIdsThatCanBlock = $this->game->playerIdsThatCanBlockEffect($activePlayerId, null);

        if (count($playerIdsThatCanBlock) > 0) {
            $this->game->stateSetPlayersMultiactive($playerIdsThatCanBlock, CompleteBlockableEffect::class, true);
        } else {
            $this->game->stateSetAllPlayersNonMultiactive(CompleteBlockableEffect::class);
        }
    }

    #[PossibleAction]
    public function actBlockOneOff(int $cardId, int $currentPlayerId): void
    {
        $this->game->actBlockOneOff($cardId, $currentPlayerId);
    }

    #[PossibleAction]
    public function actAllowOneOff(int $currentPlayerId): void
    {
        $this->game->actAllowOneOff($currentPlayerId);
    }

    public function zombie(int $playerId): void
    {
        // Default zombie action: allow the effect
        $this->actAllowOneOff($playerId);
    }
}
