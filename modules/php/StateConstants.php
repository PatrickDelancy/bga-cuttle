<?php

declare(strict_types=1);

namespace Bga\Games\cuttle;

class StateConstants
{
    // Manager states
    const STATE_BGA_GAME_SETUP = 1;
    const STATE_BGA_END_GAME = 99;

    // Player action states
    const STATE_PLAYER_CHOOSE_ACTION = 10;
    const STATE_PLAYER_FROM_STAGING = 20;
    const STATE_PLAYER_FORCED_DISCARD = 30;

    // Multiple active player states
    const STATE_PLAYERS_BLOCK_ONE_OFF = 11;

    // Game/transition states
    const STATE_COMPLETE_BLOCKABLE_EFFECT = 12;
    const STATE_NEXT_FORCE_DISCARD = 91;
    const STATE_NEXT_FINISH_FORCED_DISCARD = 92;
    const STATE_END_ROUND = 93;
    const STATE_NEW_ROUND = 94;
    const STATE_NEXT_PLAYER = 95;
}
