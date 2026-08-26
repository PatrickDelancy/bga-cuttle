<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\Games\cuttle\Game;

class PlayerChooseAction extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 10,
            type: StateType::ACTIVE_PLAYER,
            name: 'playerChooseAction',
            description: clienttranslate('${actplayer} must choose an action'),
            descriptionMyTurn: clienttranslate('${you} must choose an action'),
            updateGameProgression: true,
            transitions: [
                'endTurn' => 95,
                'pass' => 95,
                'playFromStaging' => 20,
                'blockableEffect' => 11,
                'forceDiscard' => 91,
                'zombiePass' => 95,
            ]
        );
    }

    public function getArgs(): array
    {
        return $this->game->argPlayerChooseAction();
    }

    #[PossibleAction]
    public function actPlayCardPoints(int $cardId, int $activePlayerId): string
    {
        return $this->game->actPlayCardPoints($cardId);
    }

    #[PossibleAction]
    public function actPlayCardEffect(int $cardId, ?int $targetCardId, ?int $targetPlayerId, int $activePlayerId): void
    {
        $this->game->actPlayCardEffect($cardId, $targetCardId, $targetPlayerId);
    }

    #[PossibleAction]
    public function actPlayCardScuttle(int $cardId, int $targetCardId, int $activePlayerId): string
    {
        return $this->game->actPlayCardScuttle($cardId, $targetCardId);
    }

    #[PossibleAction]
    public function actDrawCard(int $activePlayerId): string
    {
        return $this->game->actDrawCard();
    }

    #[PossibleAction]
    public function actPass(?bool $zombiePass, int $activePlayerId): string
    {
        return $this->game->actPass($zombiePass);
    }

    public function zombie(int $playerId): string
    {
        return $this->actPass(true, $playerId);
    }
}
