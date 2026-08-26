<?php

namespace Bga\Games\cuttle;

trait NotifArgsTrait
{
    private function notif_revealPlayerHands($activePlayerId)
    {
        $playerIds = $this->getPlayerIds();
        foreach ($playerIds as $playerId) {
            $handCards = $this->getCards($this->cards->getCardsInLocation('hand', $playerId));

            if ($this->handVisibleToTable($playerId)) {
                $this->bga->notify->all("revealHand", clienttranslate('${player_name} reveals ${card_names} to everyone at the table'), [
                    "playerId" => $playerId,
                    "player_name" => $this->getPlayerNameById($playerId),
                    "card_names" => implode(', ', array_map(fn($c) => clienttranslate($c['name']), $handCards)),
                    "i18n" => ['card_names'],

                    "playerHands" => [$playerId => $handCards],
                ]);
            } else if ($playerId != $activePlayerId) {
                $this->bga->notify->player($activePlayerId, "revealHand", clienttranslate('${player_name} reveals ${card_names} to you in their hand'), [
                    "playerId" => $playerId,
                    "player_name" => $this->getPlayerNameById($playerId),
                    "card_names" => implode(', ', array_map(fn($c) => clienttranslate($c['name']), $handCards)),
                    "i18n" => ['card_names'],

                    "playerHands" => [$playerId => $handCards],
                ]);
            }
        }
    }

    private function notif_revealNewHandCards($activePlayerId, $cards)
    {
        if ($this->handVisibleToTable($activePlayerId)) {
            $this->bga->notify->all("revealHand", clienttranslate('${player_name} reveals ${card_names} added to their hand'), [
                "playerId" => $activePlayerId,
                "player_name" => $this->getPlayerNameById($activePlayerId),
                "card_names" => implode(', ', array_map(fn($c) => clienttranslate($c['name']), $cards)),
                "i18n" => ['card_names'],

                "playerHands" => [$activePlayerId => $cards],
            ]);
        } else {
            $playerIdsWithSpyglass = $this->dbGetPlayerIdsWithSpyglass();
            foreach ($playerIdsWithSpyglass as $spyingPlayerId) {
                if ($spyingPlayerId == $activePlayerId) continue;

                $this->bga->notify->player($spyingPlayerId, "revealHand", clienttranslate('${player_name} reveals ${card_names} added to their hand'), [
                    "playerId" => $activePlayerId,
                    "player_name" => $this->getPlayerNameById($activePlayerId),
                    "card_names" => implode(', ', array_map(fn($c) => clienttranslate($c['name']), $cards)),
                    "i18n" => ['card_names'],

                    "playerHands" => [$activePlayerId => $cards],
                ]);
            }
        }
    }
}
