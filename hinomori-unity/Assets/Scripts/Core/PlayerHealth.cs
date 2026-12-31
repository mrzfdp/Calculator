using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Player health. Separate from stamina. Death triggers a state change and
    /// respawn at the last checkpoint. ORIGINAL prototype.
    /// </summary>
    public class PlayerHealth : MonoBehaviour
    {
        [SerializeField] private float maxHealth = 100f;
        [SerializeField] private float respawnDelay = 1.5f;

        private float _current;
        private bool _dead;
        private float _respawnTimer;
        private PlayerCombat _combat;

        public float CurrentHealth => _current;
        public float MaxHealth => maxHealth;
        public float HealthFraction => maxHealth > 0f ? _current / maxHealth : 0f;
        public bool IsDead => _dead;

        private void Awake()
        {
            _current = maxHealth;
            _combat = GetComponent<PlayerCombat>();
        }

        public void TakeDamage(float amount)
        {
            if (_dead) return;
            _current = Mathf.Max(0f, _current - amount);
            if (_current <= 0f) Die();
        }

        private void Die()
        {
            _dead = true;
            _respawnTimer = respawnDelay;
            if (_combat != null) _combat.ForceStagger(respawnDelay);
        }

        private void Update()
        {
            if (_dead)
            {
                _respawnTimer -= Time.deltaTime;
                if (_respawnTimer <= 0f)
                {
                    var save = FindObjectOfType<SaveSystem>();
                    save?.WarpToCheckpoint();
                    _current = maxHealth;
                    _dead = false;
                }
            }
        }
    }
}
