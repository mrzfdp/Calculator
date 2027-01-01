using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Health + stagger tracking for an enemy. Damage application, death, and
    /// the interface consumed by PlayerCombat / ParrySystem.
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class EnemyHealth : MonoBehaviour
    {
        [SerializeField] private EnemyArchetype archetype;

        private float _currentHealth;
        private bool _dead;

        public EnemyArchetype Archetype => archetype;
        public string ArchetypeDisplay => archetype != null ? archetype.displayName : "Enemy";
        public float CurrentHealth => _currentHealth;
        public float MaxHealth => archetype != null ? archetype.maxHealth : 60f;
        public bool IsDead => _dead;
        public float HealthFraction => MaxHealth > 0f ? _currentHealth / MaxHealth : 0f;

        /// <summary>Event raised when the enemy dies (for spawn-cleanup / SFX / scoring).</summary>
        public event System.Action<EnemyHealth> OnDeath;

        private void Awake()
        {
            if (archetype == null)
            {
                Debug.LogWarning("[EnemyHealth] No archetype assigned to " + name + ". Using defaults.");
            }
            _currentHealth = MaxHealth;
        }

        /// <summary>
        /// Apply damage. If <paramref name="staggerAttempt"/> is true, also feed the
        /// stagger tracker (so well-timed hits build to a stagger).
        /// </summary>
        public void TakeDamage(float damage, HEnum.HitType type, bool staggerAttempt, float staggerMultiplier = 1f)
        {
            if (_dead) return;
            _currentHealth = Mathf.Max(0f, _currentHealth - damage);

            var stagger = GetComponent<EnemyStagger>();
            if (staggerAttempt && stagger != null)
            {
                stagger.AddStaggerDamage(staggerMultiplier * 12f * (type == HEnum.HitType.Heavy ? 1.6f : 1f));
            }

            if (_currentHealth <= 0f)
            {
                Die();
            }
        }

        private void Die()
        {
            _dead = true;
            OnDeath?.Invoke(this);
            var ai = GetComponent<EnemyAI>();
            ai?.OnDeath();
        }
    }
}
