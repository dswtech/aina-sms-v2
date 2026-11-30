<?php

namespace App\Enums;

enum SalesCategory: string
{
    case Trainee = 'trainee';
    case Silver = 'silver';
    case Gold = 'gold';
    case Platinum = 'platinum';

    public function label(): string
    {
        return ucfirst($this->value);
    }
}
