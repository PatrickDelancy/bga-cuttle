<?php

namespace Bga\Games\cuttle;

use Bga\Games\cuttle\States\NextPlayer;
use Bga\Games\cuttle\States\NextFinishForcedDiscard;
use Bga\Games\cuttle\States\PlayersBlockOneOff;
use Bga\Games\cuttle\States\CompleteBlockableEffect;

require_once('actions.cardeffects.php');

trait ActionTrait
{
    use ActionCardEffectsTrait;

    public function actDrawCard(): string
    {
        $activePlayerId = (int)$this->getActivePlayerId();

        $handLimit = $this->globals->get(RULE_HAND_LIMIT);
        if ($handLimit > 0 &&  $this->cards->countCardsInLocation('hand', $activePlayerId) >= $handLimit)
            throw new \Bga\GameFramework\UserException(clienttranslate('You are already at the hand limit and cannot draw more cards'));

        $drawnCard = $this->getCard($this->cards->pickCard('deck', $activePlayerId));
        if ($drawnCard == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Draw pile is empty. Choose a different action.'));

        $this->bga->playerStats->inc('drawn_from_deck', 1, $activePlayerId);
        $this->bga->notify->all("cardDrawn", clienttranslate('${player_name} adds ${card_count} card(s) to their hand'), [
            "playerId" => $activePlayerId,
            "player_name" => $this->getPlayerNameById($activePlayerId),
            "card_count" => 1,

            "drawToHand" => [Card::onlyId($drawnCard)],
        ]);

        $this->bga->notify->player($activePlayerId, "cardDrawnSelf", clienttranslate('${card_name} is added to your hand'), [
            "playerId" => $activePlayerId,
            "card_name" => $drawnCard['name'],
            "i18n" => ['card_name'],

            "drawToHand" => [$drawnCard],
            "playerReturnedCardIds" => [$activePlayerId => null],
        ]);

        if ($this->handVisibleToTable($activePlayerId)) {
            $this->bga->notify->all("revealHand", clienttranslate('${player_name} reveals ${card_names} to you in their hand'), [
                "playerId" => $activePlayerId,
                "player_name" => $this->getPlayerNameById($activePlayerId),
                "card_names" => $drawnCard['name'],
                "i18n" => ['card_name'],

                "playerHands" => [$activePlayerId => [$drawnCard]],
            ]);
        } else {
            $playerIdsWithSpyglass = $this->dbGetPlayerIdsWithSpyglass();
            foreach ($playerIdsWithSpyglass as $spyingPlayerId) {
                if ($spyingPlayerId == $activePlayerId) continue;

                $this->bga->notify->player($spyingPlayerId, "revealHand", clienttranslate('${player_name} reveals ${card_names} to you in their hand'), [
                    "playerId" => $activePlayerId,
                    "player_name" => $this->getPlayerNameById($activePlayerId),
                    "card_names" => $drawnCard['name'],
                    "i18n" => ['card_name'],

                    "playerHands" => [$activePlayerId => [$drawnCard]],
                ]);
            }
        }

        $this->globals->set(K_PASS_COUNT, 0);
        return NextPlayer::class;
    }

    public function actPlayDiscard(int $cardId, ?int $cardId2, bool $forcedDiscard = false): string
    {
        $activePlayerId = (int)$this->getActivePlayerId();
        $cardIds = [$cardId];
        if ($cardId2 !== null)
            $cardIds[] = $cardId2;

        if (count(array_unique($cardIds)) !== count($cardIds))
            throw new \Bga\GameFramework\UserException(clienttranslate('You must select different cards to discard'));

        if ($forcedDiscard) {
            $handCount = (int)$this->cards->countCardsInLocation('hand', $activePlayerId);
            $requiredCardCount = min(2, $handCount);
            if (count($cardIds) !== $requiredCardCount)
                throw new \Bga\GameFramework\UserException(clienttranslate('You must discard the required number of cards'));
        } else if (count($cardIds) !== 1) {
            throw new \Bga\GameFramework\UserException(clienttranslate('You must select one card to discard'));
        }

        $cards = [];
        foreach ($cardIds as $id) {
            $card = $this->getCard($this->cards->getCard($id));
            if ($card == null)
                throw new \Bga\GameFramework\UserException(clienttranslate('Unknown card id'));
            if ($forcedDiscard)
                $this->requireCardInHand($card, $activePlayerId);
            else
                $this->requireCardInHandOrStaging($card, $activePlayerId);
            $cards[] = $card;
        }

        foreach ($cardIds as $id)
            $this->cards->playCard($id);

        $this->bga->playerStats->inc('played_for_discard', count($cards), $activePlayerId);
        $this->bga->notify->all("cardPlayed", clienttranslate('${player_name} discards ${card_names}'), [
            "playerId" => $activePlayerId,
            "player_name" => $this->getActivePlayerName(),
            "card_names" => implode(', ', array_map(fn($c) => clienttranslate($c['name']), $cards)),

            "moveToDiscard" => $cards
        ]);

        $this->globals->set(K_PASS_COUNT, 0);
        return $forcedDiscard ? NextFinishForcedDiscard::class : NextPlayer::class;
    }

    private function requireCardInHandOrStaging(array $card, int $playerId): void
    {
        $isOwnedHandCard = $card['location'] === 'hand'
            && $card['location_arg'] === $playerId;
        $isStagedCard = $card['location'] === 'staging';

        if (!$isOwnedHandCard && !$isStagedCard) {
                throw new \Bga\GameFramework\UserException(clienttranslate('This card is not in your hand'));
        }
    }

    private function requireCardInHand(array $card, int $playerId): void
    {
        if ($card['location'] !== 'hand' || $card['location_arg'] !== $playerId) {
            throw new \Bga\GameFramework\UserException(clienttranslate('This card is not in your hand'));
        }
    }

    private function requireTargetCard(?array $targetCard, string $message): array
    {
        if ($targetCard === null)
            throw new \Bga\GameFramework\UserException(clienttranslate($message));

        return $targetCard;
    }

    private function requireOpponentTargetCard(array $targetCard, int $activePlayerId): array
    {
        if (!in_array($targetCard['location'], ['points', 'effects'], true)
            || $targetCard['location_arg'] === $activePlayerId) {
            throw new \Bga\GameFramework\UserException(clienttranslate('Target card must belong to an opponent'));
        }

        return $targetCard;
    }

    private function requireOpponentTargetPlayer(?int $targetPlayerId, int $activePlayerId): int
    {
        if ($targetPlayerId === null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Target player required'));

        $playerIds = array_map('intval', $this->getPlayerIds());
        if (!in_array($targetPlayerId, $playerIds, true) || $targetPlayerId === $activePlayerId)
            throw new \Bga\GameFramework\UserException(clienttranslate('Target player must be an opponent'));

        if ($this->cards->countCardsInLocation('hand', $targetPlayerId) === 0)
            throw new \Bga\GameFramework\UserException(clienttranslate('The other player does not have any cards in their hand'));

        return $targetPlayerId;
    }

    private function checkCardPlayableForScuttle(int $cardId, int $targetCardId)
    {
        $activePlayerId = (int)$this->getActivePlayerId();

        $card = $this->getCard($this->cards->getCard($cardId));
        if ($card == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Unknown card id'));
        $this->requireCardInHandOrStaging($card, $activePlayerId);
        if ($card['points'] == 0)
            throw new \Bga\GameFramework\UserException(clienttranslate('This card is not a points card'));

        $targetCard = $this->getCard($this->cards->getCard($targetCardId));
        if ($targetCard == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Unknown target card id'));
        if ($targetCard['location'] != 'points')
            throw new \Bga\GameFramework\UserException(clienttranslate('Target card is not an active point card'));
        if ($targetCard['points'] == 0)
            throw new \Bga\GameFramework\UserException(clienttranslate('This card is not a points card'));

        $returnedCardId = $this->dbGetPlayerReturnedCardId($activePlayerId);
        if ($returnedCardId == $card['id'])
            throw new \Bga\GameFramework\UserException(clienttranslate('You cannot play a card on the round it was returned to your hand'));

        if ($card['strength'] < $targetCard['strength']) {
            throw new \Bga\GameFramework\UserException(clienttranslate('Target card must be lower value than the one you are playing'));
        }

        return [
            'activePlayerId' => $activePlayerId,
            'card' => $card,
            'targetCard' => $targetCard,
        ];
    }
    public function actPlayCardScuttle(int $cardId, int $targetCardId): string
    {
        [
            'activePlayerId' => $activePlayerId,
            'card' => $card,
            'targetCard' => $targetCard,
        ] = $this->checkCardPlayableForScuttle($cardId, $targetCardId);

        $unstageCards = $this->returnStagedCards($card);

        $attachedCardIds = $this->dbGetAttachedCardIds($targetCard['id']);
        $cardIdsToDiscard = array_merge([$card['id'], $targetCard['id']], $attachedCardIds);

        $this->cards->moveCards($cardIdsToDiscard, 'discard');
        $this->dbClearCardParentIds($cardIdsToDiscard);
        $cardsToDiscard = $this->getCards($this->cards->getCards($cardIdsToDiscard));

        $this->bga->playerStats->inc('played_for_scuttle', 1, $activePlayerId);
        $this->bga->notify->all(
            "cardPlayed",
            clienttranslate('${player_name} uses ${card_name} to scuttle ${target_card_name} to the discard pile'),
            array_merge_recursive($this->dbRecalculatePlayerStatuses(), [
                "playerId" => $activePlayerId,
                "player_name" => $this->getActivePlayerName(),
                "card_name" => $card['name'],
                "target_card_name" => $targetCard['name'],
                "i18n" => ['card_name', 'target_card_name'],

                "unstageCards" => $unstageCards,
                "moveToDiscard" => $cardsToDiscard,
            ])
        );

        $this->globals->set(K_PASS_COUNT, 0);
        return NextPlayer::class;
    }

    private function checkCardPlayableForPoints(int $cardId)
    {
        $activePlayerId = (int)$this->getActivePlayerId();

        $card = $this->getCard($this->cards->getCard($cardId));
        if ($card == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Unknown card id'));
        $this->requireCardInHandOrStaging($card, $activePlayerId);
        if ($card['points'] == 0)
            throw new \Bga\GameFramework\UserException(clienttranslate('This card is not a points card'));

        $returnedCardId = $this->dbGetPlayerReturnedCardId($activePlayerId);
        if ($returnedCardId == $card['id'])
            throw new \Bga\GameFramework\UserException(clienttranslate('You cannot play a card on the round it was returned to your hand'));

        return [
            'activePlayerId' => $activePlayerId,
            'card' => $card,
        ];
    }
    public function actPlayCardPoints(int $cardId): string
    {
        [
            'activePlayerId' => $activePlayerId,
            'card' => $card
        ] = $this->checkCardPlayableForPoints($cardId);

        $unstageCards = $this->returnStagedCards($card);

        $this->cards->moveCard($cardId, 'points', $activePlayerId);

        $newPoints = $this->dbIncPoints($activePlayerId, $card['points']);

        $this->bga->playerStats->inc('played_for_points', 1, $activePlayerId);
        $this->bga->notify->all(
            "cardPlayed",
            clienttranslate('${player_name} plays ${card_name} for ${points} points'),
            array_merge($this->dbRecalculatePlayerStatuses(), [
                "playerId" => $activePlayerId,
                "player_name" => $this->getActivePlayerName(),
                "card_name" => $card['name'],
                "points" => $card['points'],
                "i18n" => ['card_name'],

                "unstageCards" => $unstageCards,
                "moveToPoints" => [$card],
                "playerPoints" => [$activePlayerId => $newPoints],
            ])
        );

        $this->globals->set(K_PASS_COUNT, 0);
        // at the end of the action, move to the next state
        return NextPlayer::class;
    }

    private function checkCardPlayableForEffect(int $cardId, ?int $targetCardId, ?int $targetPlayerId)
    {
        $activePlayerId = (int)$this->getActivePlayerId();

        $card = $this->getCard($this->cards->getCard($cardId));

        if ($card == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Unknown card id'));

        $returnedCardId = $this->dbGetPlayerReturnedCardId($activePlayerId);
        if ($returnedCardId == $card['id'])
            throw new \Bga\GameFramework\UserException(clienttranslate('You cannot play a card on the round it was returned to your hand'));

        $this->requireCardInHandOrStaging($card, $activePlayerId);
        if ($card['effect_type'] == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('This card has no playable effect'));

        $targetCard = null;
        if ($targetCardId != null) {
            $targetCard = $this->getCard($this->cards->getCard($targetCardId));
            $targetCard = $this->requireTargetCard($targetCard, 'Unknown target card id');
        }

        switch ($card['type']) {
            case 2:
                $targetCard = $this->requireTargetCard($targetCard, 'You must select an active permanent effect to scrap');
                $this->requireOpponentTargetCard($targetCard, $activePlayerId);
                if ($targetCard['location'] !== 'effects'
                    && !($targetCard['location'] === 'points' && $targetCard['points'] === 0))
                    throw new \Bga\GameFramework\UserException(clienttranslate('Target card must be an active permanent effect'));
                break;
            case 3:
                $handLimit = $this->globals->get(RULE_HAND_LIMIT);
                if ($handLimit > 0 &&  $this->cards->countCardsInLocation('hand', $activePlayerId) > $handLimit)
                    throw new \Bga\GameFramework\UserException(clienttranslate('You are already at the hand limit and cannot draw more cards'));

                $targetCard = $this->requireTargetCard($targetCard, 'You must select a card to add to your hand');
                if ($targetCard['location'] !== 'discard')
                    throw new \Bga\GameFramework\UserException(clienttranslate('Target card must come from the discard pile'));
                break;
            case 4:
                $targetPlayerId = $this->requireOpponentTargetPlayer($targetPlayerId, $activePlayerId);
                break;
            case 5:
                if ($targetCard == null) {
                    $cardsInHand = count(array_filter($this->cards->getCardsInLocation('hand', $activePlayerId), fn($c) => $c['id'] != $cardId));

                    if ($cardsInHand > 0 && $this->globals->get(RULE_5_DISCARD_TO_DRAW))
                        throw new \Bga\GameFramework\UserException(clienttranslate('You must select a card to discard'));
                } else if ($targetCard['location'] != 'hand' || $targetCard['location_arg'] != $activePlayerId) {
                    throw new \Bga\GameFramework\UserException(clienttranslate('The card to discard is not in your hand'));
                }
                break;
            case 9:
                $targetCard = $this->requireTargetCard($targetCard, 'You must select an active card');
                $this->requireOpponentTargetCard($targetCard, $activePlayerId);
                if ($targetCard['location'] !== 'effects'
                    && !($targetCard['location'] === 'points'
                        && ($this->globals->get(RULE_9_TARGET_ANY) || $targetCard['points'] === 0)))
                    throw new \Bga\GameFramework\UserException(clienttranslate('Target card is not valid for this effect'));
                break;
            case 11:
                $targetCard = $this->requireTargetCard($targetCard, 'You must select an active point card');
                $this->requireOpponentTargetCard($targetCard, $activePlayerId);
                if ($targetCard['points'] <= 0 || $targetCard['location'] !== 'points')
                    throw new \Bga\GameFramework\UserException(clienttranslate('Target card must be an active point card'));
                break;
            case 15:
                $targetCard = $this->requireTargetCard($targetCard, 'You must select an active permanent effect');
                $this->requireOpponentTargetCard($targetCard, $activePlayerId);
                if ($targetCard['location'] !== 'effects')
                    throw new \Bga\GameFramework\UserException(clienttranslate('Target card must be an active permanent effect'));
                break;
            case 1:
            case 6:
            case 7:
            case 8:
            case 10:
            case 12:
            case 13:
            default:
                break;
        }

        if ($targetCard !== null
            && $targetCard['shieldable']
            && $this->dbGetPlayerShield($targetCard['location_arg'])
            && $card['blockable_by_shield'])
            throw new \Bga\GameFramework\UserException(clienttranslate('Target card is protected from this effect'));

        return [
            'activePlayerId' => $activePlayerId,
            'card' => $card,
            'targetCard' => $targetCard,
        ];
    }
    public function actPlayCardEffect(int $cardId, ?int $targetCardId, ?int $targetPlayerId): void
    {
        [
            'activePlayerId' => $activePlayerId,
            'card' => $card,
            'targetCard' => $targetCard,
        ] = $this->checkCardPlayableForEffect($cardId, $targetCardId, $targetPlayerId);

        $notifArgs = [];
        $notifArgs['unstageCards'] = $this->returnStagedCards($card);

        $blockableBy = $this->playerIdsThatCanBlockEffect($activePlayerId, $card);
        if (count($blockableBy) > 0) {
            $blockableAction = [
                'activePlayerId' => $activePlayerId,
                'cardId' => $cardId,
                'targetCardId' => $targetCardId,
                'targetPlayerId' => $targetPlayerId,
                'blockableBy' => $blockableBy
            ];
            $this->globals->set('blockable_action_queue', [$blockableAction]);

            $targetCard = $targetCardId == null ? null : $this->getCard($this->cards->getCard($targetCardId));
            $showTargetCard = $targetCard != null && $targetCard['location'] != 'hand' && $targetCard['location'] != 'discard';

            $this->bga->notify->all(
                "cardPlaying",
                clienttranslate('${player_name} is playing ${card_name} for one-off effect, which may be blocked'),
                array_merge_recursive($this->dbRecalculatePlayerStatuses(), $notifArgs, [
                    "playerId" => $activePlayerId,
                    "player_name" => $this->getPlayerNameById($activePlayerId),
                    "card_name" => $card['name'],
                    "i18n" => ['card_name'],

                    "blockableAction" => [
                        'activePlayerId' => $activePlayerId,
                        'cardId' => $cardId,
                        'card' => $this->getCard($this->cards->getCard($cardId)),
                        'targetCardId' => $showTargetCard ? $targetCardId : null,
                        'targetCard' => $showTargetCard ? $targetCard : null,
                        'targetPlayerId' => $targetPlayerId,
                    ]
                ])
            );

            $this->gamestate->nextState("blockableEffect");
            return;
        }

        if ($card['effect_type'] == 'One-Off' && $this->dbGetPlayerShield($activePlayerId)) {
            $this->bga->notify->all(
                "cardPlaying",
                clienttranslate('${player_name} plays ${card_name} for one-off effect, which cannot be blocked because ${player_name} has a Queen in play'),
                [
                    "playerId" => $activePlayerId,
                    "player_name" => $this->getPlayerNameById($activePlayerId),
                    "card_name" => $card['name'],
                    "i18n" => ['card_name'],
                ]
            );
        }

        $this->executePlayCardEffect($activePlayerId, $notifArgs, $card, $targetCard, $targetPlayerId);
    }

    public function actBlockOneOff(int $cardId): string
    {
        $activePlayerId = (int)$this->getCurrentPlayerId();

        $card = $this->getCard($this->cards->getCard($cardId));

        if ($card == null)
            throw new \Bga\GameFramework\UserException(clienttranslate('Unknown card id'));
        $this->requireCardInHand($card, $activePlayerId);
        if ($card['type'] != 2)
            throw new \Bga\GameFramework\UserException(clienttranslate('This card cannot be used to block the pending action'));

        $blockableActionQueue = $this->globals->get('blockable_action_queue');
        $blockableActionQueue[] = ['activePlayerId' => $activePlayerId, 'cardId' => $cardId];
        $this->globals->set('blockable_action_queue', $blockableActionQueue);

        // check if the 2 being played can be blocked by another player
        $playerIdsThatCanBlock = $this->playerIdsThatCanBlockEffect($activePlayerId, $card);
        if (count($playerIdsThatCanBlock) > 0) {
            $this->bga->notify->all(
                "cardPlaying",
                clienttranslate('${player_name} is playing ${card_name} for one-off effect, which may be blocked'),
                [
                    "playerId" => $activePlayerId,
                    "player_name" => $this->getPlayerNameById($activePlayerId),
                    "card_name" => $card['name'],
                    "i18n" => ['card_name'],

                    "blockableAction" => [
                        'activePlayerId' => $activePlayerId,
                        'cardId' => $cardId,
                        'card' => $this->getCard($this->cards->getCard($cardId))
                    ]
                ]
            );

            $this->gamestate->setPlayersMultiactive($playerIdsThatCanBlock, 'complete', true);
            return PlayersBlockOneOff::class;
        } else {
            if ($this->dbGetPlayerShield($activePlayerId)) {
                $this->bga->notify->all(
                    "cardPlaying",
                    clienttranslate('${player_name} plays ${card_name} to block a one-off effect, which cannot be blocked because ${player_name} has a Queen in play'),
                    [
                        "playerId" => $activePlayerId,
                        "player_name" => $this->getPlayerNameById($activePlayerId),
                        "card_name" => $card['name'],
                        "i18n" => ['card_name'],
                    ]
                );
            }

            if (count($blockableActionQueue) % 2 == 0) {
                $this->bga->notify->all(
                    "effectBlocked",
                    clienttranslate('${player_name} plays ${card_name} to block a one-off effect'),
                    [
                        "playerId" => $activePlayerId,
                        "player_name" => $this->getPlayerNameById($activePlayerId),
                        "card_name" => $card['name'],
                        "i18n" => ['card_name']
                    ]
                );

                return CompleteBlockableEffect::class;
            } else {
                $this->bga->notify->all(
                    "effectAllowed",
                    clienttranslate('${player_name} plays ${card_name} to block a one-off effect, un-blocking the original one-off effect'),
                    [
                        "playerId" => $activePlayerId,
                        "player_name" => $this->getPlayerNameById($activePlayerId),
                        "card_name" => $card['name'],
                        "i18n" => ['card_name']
                    ]
                );

                return CompleteBlockableEffect::class;
            }
        }
    }
    public function actAllowOneOff(): string
    {
        $activePlayerId = $this->getCurrentPlayerId();

        $this->bga->notify->all(
            "effectAllowed",
            clienttranslate('${player_name} chooses not to block the one-off effect'),
            [
                "playerId" => $activePlayerId,
                "player_name" => $this->getPlayerNameById($activePlayerId),
            ]
        );

        return CompleteBlockableEffect::class;
    }

    public function actPass(?bool $zombiePass): string
    {
        $activePlayerId = (int)$this->getActivePlayerId();

        $this->bga->playerStats->inc('turns_passed', 1, $activePlayerId);
        $this->bga->notify->all("passed", clienttranslate('${player_name} passes'), [
            "player_id" => $activePlayerId,
            "player_name" => $this->getActivePlayerName(),
        ]);

        $this->globals->inc(K_PASS_COUNT, 1);
        return NextPlayer::class;
    }

    private function returnStagedCards($playedCard)
    {
        $stagedCards = $this->getCards($this->cards->getCardsInLocation('staging'));
        if (count($stagedCards) > 0) {
            $cardsToUnstage = array_filter($stagedCards, fn($c) => $c['id'] != $playedCard['id']);
            foreach ($stagedCards as $stagedCard) {
                // except for the card being played, move all staged cards back to the deck
                $this->cards->insertCardOnExtremePosition($stagedCard['id'], 'deck', true);
            }
            return Card::onlyIds($cardsToUnstage);
        }
        return null;
    }

    public function playerIdsThatCanBlockEffect(int $activePlayerId, mixed $card)
    {
        if ($card != null && $card['effect_type'] != 'One-Off') {
            return [];
        }

        // a Queen shields its owner's one-off effects from being blocked
        if ($this->dbGetPlayerShield($activePlayerId)) {
            return [];
        }

        $playerIds = $this->getPlayerIds();
        $playerIdsThatCanBlock = [];
        $blockableActionQueue = $this->globals->get('blockable_action_queue', []);
        $otherHandsRevealed = $this->otherHandsRevealed($activePlayerId);

        foreach ($playerIds as $playerId) {
            if ($playerId == $activePlayerId) continue;

            // if hand is hidden OR player has a 2, then they should be given the chance to block a one-off effect
            if ($otherHandsRevealed) {
                $handCards = $this->cards->getCardsInLocation('hand', $playerId);
                foreach (array_filter($handCards, fn($c) => $c['type'] == 2) as $handCard) {
                    if (count(array_filter($blockableActionQueue, fn($a) => $a['cardId'] == $handCard['id'])) == 0) {
                        $playerIdsThatCanBlock[] = $playerId;
                    }
                }
            } else {
                $playerIdsThatCanBlock[] = $playerId;
            }
        }

        return $playerIdsThatCanBlock;
    }
}
