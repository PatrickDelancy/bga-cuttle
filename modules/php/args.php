<?php

namespace Bga\Games\cuttle;

trait ArgsTrait
{
    public function argPlayerChooseAction(): array
    {
        return [
            'passCount' => $this->globals->get(K_PASS_COUNT, 0)
        ];
    }
}

