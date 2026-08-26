<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;
use Bga\Games\cuttle\States\NewRound;

class EndRound extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 93,
            type: StateType::GAME
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): string|int
    {
        $currentRound = $this->game->stateGlobalsGet(\K_ROUND_NUMBER);
        $roundWinnerId = $this->game->dbGetCurrentRoundWinnerId();

        $score = 0;
        $winningScore = (int)$this->game->bga->tableOptions->get(\OPT_GAME_LENGTH);

        $playerIds = $this->game->stateGetPlayerIds();
        $playerHands = [];
        foreach ($playerIds as $playerId) {
            $playerHands[$playerId] = $this->game->stateGetHandCards($playerId);
        }
        if ($roundWinnerId !== null) {
            $score = $this->game->dbIncScore($roundWinnerId, 1);

            $playerScores = [$roundWinnerId => $score];
            $this->game->bga->notify->all("endRound", clienttranslate('${player_name} wins round ${current_round}'), [
                "player_name" => $this->game->getPlayerNameById($roundWinnerId),
                "current_round" => $currentRound,

                "playerScores" => $playerScores,
                "playerHands" => $playerHands,
            ]);
        } else {
            $this->game->bga->tableStats->inc('tied_rounds_count', 1);
            $this->game->bga->notify->all("endRound", clienttranslate('Round ${current_round} ends in a tie'), [
                "current_round" => $currentRound,
                "playerHands" => $playerHands,
            ]);
        }

        if ($score >= $winningScore) {
            return 99;
        } else {
            // rotate dealer for the next round
            $dealerId = $this->game->stateGlobalsGet(\K_DEALER_ID);
            $nextDealerId = $this->game->getPlayerAfter($dealerId);
            $this->game->stateGlobalsSet(\K_DEALER_ID, $nextDealerId);

            return NewRound::class;
        }
    }
}
