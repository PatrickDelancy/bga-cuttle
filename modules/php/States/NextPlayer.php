<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;
use Bga\Games\cuttle\States\EndRound;
use Bga\Games\cuttle\States\PlayerChooseAction;

class NextPlayer extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 95,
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
        $this->game->dbSetPlayerReturnedCardId($playerId, null);
        $this->game->bga->tableStats->inc('turns_count', 1);
        $this->game->bga->playerStats->inc('turns_count', 1, $playerId);
        $this->game->giveExtraTime($playerId);

        $roundWinnerId = $this->game->dbGetCurrentRoundWinnerId();
        if ($this->game->stateGlobalsGet(\K_PASS_COUNT, 0) >= 3 || $roundWinnerId !== null) {
            return EndRound::class;
        } else {
            $nextPlayer = $this->game->getPlayerAfter($playerId);

            if ($this->game->stateUserPreferenceGet($nextPlayer, \PREF_AUTOPASS) == 1) {
                // TODO: If no cards in hand, and no cards in deck, auto-pass
                $cardCount = $this->game->stateGetCardInLocationCount('deck');
                $cardCount += $this->game->stateGetCardInLocationCount('hand', $nextPlayer);
                if ($cardCount == 0) {
                    $this->game->bga->notify->all("autoPass", clienttranslate('${player_name} cannot play or draw cards and automatically passes'), [
                        "playerId" => $nextPlayer,
                        "player_name" => $this->game->getPlayerNameById($nextPlayer)
                    ]);

                    $nextPlayer = $this->game->getPlayerAfter($nextPlayer);
                }
            }
            $this->game->stateChangeActivePlayer($nextPlayer);
            return PlayerChooseAction::class;
        }
    }
}
