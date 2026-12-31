using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// ScriptableObject defining an enemy archetype (swordsman, spearman, brute).
    /// Pure data — no logic. Clone/instance-based tuning for each spawn.
    /// ORIGINAL prototype asset. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    [CreateAssetMenu(fileName = "NewEnemyArchetype", menuName = "Hinomori/Enemy Archetype")]
    public class EnemyArchetype : ScriptableObject
    {
        [Header("Identity")]
        [Tooltip("Display name shown in UI / debug.")]
        public string displayName = "Swordsman";

        [Header("Combat")]
        public float maxHealth = 60f;
        public float attackDamage = 12f;
        public float attackRange = 2.2f;
        public float attackCooldown = 1.8f;
        public float attackWindup = 0.45f;   // telegraph duration before the hit
        public float attackActive = 0.12f;   // hit active window
        public float attackRecover = 0.6f;

        [Header("Behavior")]
        [Tooltip("How quickly the enemy closes distance to the player (0-1).")]
        public float aggression = 0.7f;
        [Tooltip("Pause before re-engaging after a stagger/recovery.")]
        public float reengagementDelay = 1.0f;
        [Tooltip("Chance the enemy blocks incoming light attacks.")]
        public float blockChance = 0.25f;
        [Tooltip("Chance the enemy parries incoming attacks during a parry window.")]
        public float parryChance = 0.15f;

        [Header("Stance effectiveness (how much damage this enemy takes from each stance, multiplier)")]
        public float stanceMultiplier_Swift = 1.0f;   // Swift: generalist
        public float stanceMultiplier_Steel = 1.0f;   // Steel:   vs swordsman
        public float stanceMultiplier_Spear = 1.0f;   // Spear:   vs spearman
        public float stanceMultiplier_Heavy = 1.0f;   // Heavy:   vs brute
    }
}
