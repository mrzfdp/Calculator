using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Shared enums for the combat system.
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public static class HEnum
    {
        /// <summary>Which of the four combat stances the player is currently using.</summary>
        public enum Stance
        {
            Swift,    // generalist — balanced
            Steel,    // best vs swordsman
            Spear,    // best vs spearman
            Heavy     // best vs brute
        }

        /// <summary>Player combat state machine states.</summary>
        public enum PlayerState
        {
            Idle,
            Moving,
            LightAttack,
            HeavyAttack,
            Blocking,
            Parrying,
            Dodging,
            Staggered,
            Dead
        }

        /// <summary>Enemy AI state machine states.</summary>
        public enum EnemyState
        {
            Idle,
            Chasing,
            WindingUp,     // telegraph
            Attacking,
            Blocking,
            Staggered,
            Recovering,
            Dead
        }

        /// <summary>Hit type for damage application.</summary>
        public enum HitType
        {
            Light,
            Heavy,
            Stagger
        }
    }
}
