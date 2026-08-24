<?php

namespace Bga\Games\cuttle;

trait DbTrait
{
    public function dbGetPoints(int $player_id): int
    {
        return (int)$this->getUniqueValueFromDB("SELECT player_points FROM player WHERE player_id = $player_id");
    }
    public function dbSetPoints(int $player_id, int $count): void
    {
        $this->DbQuery("UPDATE player SET player_points = $count WHERE player_id = $player_id");
    }
    public function dbIncPoints(int $player_id, int $inc): int
    {
        $count = $this->dbGetPoints($player_id);
        if ($inc != 0) {
            $count += $inc;
            $this->dbSetPoints($player_id, $count);
        }
        return $count;
    }
    public function dbResetPlayerPoints(): void
    {
        $this->DbQuery("UPDATE player SET player_points = 0");
    }


    public function dbGetScore(int $player_id): int
    {
        return $this->bga->playerScore->get((int) $player_id);
    }
    public function dbSetScore(int $player_id, int $score): void
    {
        $this->bga->playerScore->set((int) $player_id, (int) $score);
    }
    public function dbIncScore(int $player_id, int $inc): int
    {
        return $this->bga->playerScore->inc((int) $player_id, (int) $inc);
    }


    public function dbGetTargetPoints(int $player_id): int
    {
        return (int)$this->getUniqueValueFromDB("SELECT player_target_points FROM player WHERE player_id = $player_id");
    }
    public function dbSetTargetPoints(int $player_id, int $count): void
    {
        $this->DbQuery("UPDATE player SET player_target_points = $count WHERE player_id = $player_id");
    }


    public function dbRecalculatePlayerPoints(int $playerId): int
    {
        $points = 0;
        $pointCards = $this->getCards($this->cards->getCardsInLocation('points', $playerId));

        foreach ($pointCards as $card) {
            $points += $card['points'];
        }

        $this->dbSetPoints($playerId, $points);
        return $points;
    }
    public function dbRecalculatePlayersPoints(): array
    {
        $playerIds = $this->getPlayerIds();
        $playerPoints = [];
        foreach ($playerIds as $playerId) {
            $playerPoints[$playerId] = $this->dbRecalculatePlayerPoints($playerId);
        }
        return $playerPoints;
    }

    public function dbGetPlayerIdsWithSpyglass(): array
    {
        return array_keys($this->getCollectionFromDb("SELECT `card_location_arg` FROM `card` WHERE `card_location` = 'effects' AND `card_type` = '8'"));
    }
    public function dbGetPlayerHasSpyglass(int $playerId): bool
    {
        $playerIdsWithSpyglass = $this->dbGetPlayerIdsWithSpyglass();
        return in_array($playerId, $playerIdsWithSpyglass);
    }

    public function dbGetCurrentRoundWinnerId(): ?int
    {
        $playerId = $this->getUniqueValueFromDB("SELECT `player_id` FROM `player` WHERE `player_points` >= `player_target_points`");
        return $playerId == null ? null : intval($playerId);
    }

    public function dbGetPlayerShield(int $playerId): bool
    {
        return (bool)$this->getUniqueValueFromDB("SELECT player_shielded FROM player WHERE player_id = $playerId");
    }
    public function dbSetPlayerShield(int $playerId, bool $shielded): void
    {
        $shieldedBit = $shielded ? 1 : 0;
        $this->DbQuery("UPDATE player SET player_shielded = $shieldedBit WHERE player_id = $playerId");
    }

    public function dbGetPlayerReturnedCardId(int $playerId): ?int
    {
        $cardId = $this->getUniqueValueFromDB("SELECT player_returned_card_id FROM player WHERE player_id = $playerId");
        return $cardId === null ? null : intval($cardId);
    }
    public function dbGetPlayerReturnedCardIds(array $playerIds): array
    {
        if (count($playerIds) === 0)
            return [];

        $playerIdList = implode(', ', array_map('intval', $playerIds));
        $rows = $this->getCollectionFromDb("SELECT player_id, player_returned_card_id FROM player WHERE player_id IN ($playerIdList)");
        $cardIds = [];
        foreach ($rows as $playerId => $row) {
            $cardId = $row['player_returned_card_id'];
            $cardIds[(int)$playerId] = $cardId === null ? null : intval($cardId);
        }

        return $cardIds;
    }
    public function dbSetPlayerReturnedCardId(int $playerId, ?int $cardId): void
    {
        $sqlCardId = $cardId == null ? 'null' : $cardId;
        $this->DbQuery("UPDATE player SET player_returned_card_id = $sqlCardId WHERE player_id = $playerId");
    }
    public function dbClearPlayerReturnedCardIds(): void
    {
        $this->DbQuery("UPDATE player SET player_returned_card_id = NULL");
    }

    // public function dbGetPrivateUserStatuses($activePlayerId)
    // {
    //     $playerIds = $this->getPlayerIds();

    //     $playerHands = [];
    //     foreach ($playerIds as $playerId) {
    //         if ($this->handVisibleToPlayer($playerId, $activePlayerId)) {
    //             $playerHands[$playerId] = $this->getCards($this->cards->getCardsInLocation('hand', $playerId));
    //         }
    //     }

    //     return [
    //         'playerHands' => $playerHands,
    //     ];
    // }

    public function dbCalculatePlayerStatuses($activePlayerId = null, $includePlayerHands = false): array
    {
        $playerIds = $this->getPlayerIds();

        $targetPoints = [];
        $playerPoints = [];
        $playerShields = [];
        $playerReturnedCardIds = [];

        $playerSpyglasses = [];
        $playerHands = [];
        $cardData = $this->getAllCardData();
        $playerReturnedCardIds = $this->dbGetPlayerReturnedCardIds($playerIds);

        foreach ($playerIds as $playerId) {
            $pointCards = $this->cards->getCardsInLocation('points', $playerId);
            $effectCards = $this->cards->getCardsInLocation('effects', $playerId);

            $points = 0;
            foreach ($pointCards as $pointCard)
                $points += $cardData[(int)$pointCard['type']]['points'];

            $kingCount = 0;
            foreach ($effectCards as $effectCard) {
                switch ((int)$effectCard['type']) {
                    case 8:
                        $playerSpyglasses[$playerId] = true;
                        break;
                    case 12:
                        $playerShields[$playerId] = true;
                        break;
                    case 13:
                        $kingCount++;
                        break;
                }
            }

            if (!isset($playerSpyglasses[$playerId])) {
                $playerSpyglasses[$playerId] = false;
            }
            if (isset($playerShields[$playerId]) && $playerShields[$playerId] == true) {
                $playerShields[$playerId] = true;
            } else {
                $playerShields[$playerId] = false;
            }

            if ($includePlayerHands && $this->handVisibleToPlayer($playerId, $activePlayerId)) {
                $playerHands[$playerId] = $this->getCards($this->cards->getCardsInLocation('hand', $playerId));
            }

            $playerReturnedCardIds[$playerId] ??= null;
            $playerPoints[$playerId] = $points;
            $targetPoints[$playerId] = $this->globals->get(RULE_TARGET_KING_POINTS)[$kingCount];
        }

        return [
            'playerHands' => $playerHands,
            'playerSpyglasses' => $playerSpyglasses,
            'targetPoints' => $targetPoints,
            'playerPoints' => $playerPoints,
            'playerShields' => $playerShields,
            'playerReturnedCardIds' => $playerReturnedCardIds,
            'deckCount' => $this->cards->countCardsInLocation('deck'),
        ];
    }

    public function dbPersistPlayerStatuses(array $statuses): void
    {
        foreach ($statuses['playerShields'] as $playerId => $shielded)
            $this->dbSetPlayerShield($playerId, $shielded);

        foreach ($statuses['playerPoints'] as $playerId => $points)
            $this->dbSetPoints($playerId, $points);

        foreach ($statuses['targetPoints'] as $playerId => $targetPoints)
            $this->dbSetTargetPoints($playerId, $targetPoints);
    }

    public function dbRecalculatePlayerStatuses($activePlayerId = null, $includePlayerHands = false): array
    {
        $statuses = $this->dbCalculatePlayerStatuses($activePlayerId, $includePlayerHands);
        $this->dbPersistPlayerStatuses($statuses);
        return $statuses;
    }

    public function dbGetCardPlayMeta(int $card_id): ?array
    {
        $playMeta = $this->getUniqueValueFromDB("SELECT card_play_meta FROM card WHERE card_id = $card_id");
        return json_decode($playMeta, true);
    }
    public function dbSetCardPlayMeta(int $card_id, mixed $meta = null): void
    {
        $encodedMeta = $this->escapeStringForDB(json_encode($meta, JSON_THROW_ON_ERROR));
        $this->DbQuery("UPDATE `card` SET card_play_meta = '$encodedMeta' WHERE card_id = $card_id");
    }
    public function dbClearCardPlayMeta(?array $card_ids = null): void
    {
        if ($card_ids == null) {
            $this->DbQuery("UPDATE `card` SET card_play_meta = NULL");
        } else if (count($card_ids) > 0) {
            $paramString = implode(", ", $card_ids);
            $this->DbQuery("UPDATE `card` SET card_play_meta = NULL WHERE card_id IN ( $paramString )");
        }
    }

    public function dbGetCardParentId(int $card_id): ?int
    {
        $parentId = $this->getUniqueValueFromDB("SELECT card_parent_id FROM card WHERE card_id = $card_id");
        return $parentId === null ? null : (int)$parentId;
    }
    public function dbGetCardParentIds(array $cardIds): array
    {
        $cardIds = array_values(array_unique(array_map('intval', $cardIds)));
        if (count($cardIds) === 0)
            return [];

        $cardIdList = implode(', ', $cardIds);
        $rows = $this->getCollectionFromDb("SELECT card_id, card_parent_id FROM card WHERE card_id IN ($cardIdList)");
        $parentIds = [];
        foreach ($rows as $cardId => $row) {
            if ($row['card_parent_id'] !== null)
                $parentIds[(int)$cardId] = intval($row['card_parent_id']);
        }

        return $parentIds;
    }
    public function dbSetCardParentId(int $card_id, ?int $parent_id = null): void
    {
        if ($parent_id == null)
            $parent_id = 'NULL';
        $this->DbQuery("UPDATE `card` SET card_parent_id = $parent_id WHERE card_id = $card_id");
    }
    public function dbClearCardParentIds(?array $card_ids = null): void
    {
        if ($card_ids == null) {
            $this->DbQuery("UPDATE `card` SET card_parent_id = NULL");
        } else if (count($card_ids) > 0) {
            $paramString = implode(", ", $card_ids);
            $this->DbQuery("UPDATE `card` SET card_parent_id = NULL WHERE card_id IN ( $paramString )");
        }
    }
    public function dbGetAttachedCardIds(int $parentCardId): array
    {
        $attachedCards = [];
        $childCardId = $this->getUniqueValueFromDB("SELECT card_id FROM card WHERE card_parent_id = $parentCardId");
        if ($childCardId != null) {
            $attachedCards = array_merge([$childCardId], $this->dbGetAttachedCardIds($childCardId));
        }
        return $attachedCards;
    }
    public function dbGetAncestorCardIds(int $cardId): array
    {
        $parentId = $this->dbGetCardParentId($cardId);
        if ($parentId == null)
            return [];

        return array_merge([$parentId], $this->dbGetAncestorCardIds($parentId));
    }
}
