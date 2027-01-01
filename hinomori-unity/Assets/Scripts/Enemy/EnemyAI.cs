using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace Hinomori
{
    /// <summary>
    /// Enemy AI: chase, telegraph (wind-up), attack, block/parry, recover, stagger, die.
    /// Behavior driven by the EnemyArchetype ScriptableObject. Navigation uses NavMeshAgent
    /// if available, otherwise simple steering.
    ///
    /// ORIGINAL prototype. No Ghost of Tsushima / Sony / Sucker Punch content.
    /// </summary>
    public class EnemyAI : MonoBehaviour
    {
        [Header("References")]
        [SerializeField] private EnemyHealth health;
        [SerializeField] private EnemyStagger stagger;
        [SerializeField] private Transform player;
        [SerializeField] private LayerMask obstacleLayer;

        [Header("Runtime (from archetype, set on Awake)")]
        private float _maxHealth, _damage, _range, _cooldown, _windup, _active, _recover;
        private float _aggression, _reengagement, _blockChance, _parryChance;
        private string _displayName;

        private HEnum.EnemyState _state = HEnum.EnemyState.Idle;
        private float _stateTimer;
        private float _cooldownTimer;
        private bool _attackResolved;
        private Vector3 _lastPlayerPos;

        // Movement
        private NavMeshAgent _nav;
        private bool _hasNav;

        private void Awake()
        {
            if (health == null) health = GetComponent<EnemyHealth>();
            if (stagger == null) stagger = GetComponent<EnemyStagger>();
            if (player == null) player = GameObject.FindGameObjectWithTag("Player")?.transform;

            var arch = health?.Archetype;
            if (arch != null)
            {
                _maxHealth = arch.maxHealth;
                _damage = arch.attackDamage;
                _range = arch.attackRange;
                _cooldown = arch.attackCooldown;
                _windup = arch.attackWindup;
                _active = arch.attackActive;
                _recover = arch.attackRecover;
                _aggression = arch.aggression;
                _reengagement = arch.reengagementDelay;
                _blockChance = arch.blockChance;
                _parryChance = arch.parryChance;
                _displayName = arch.displayName;
            }
            else
            {
                _displayName = name;
            }

            _nav = GetComponent<NavMeshAgent>();
            _hasNav = _nav != null;
            _cooldownTimer = Random.Range(0.4f, 1.6f);
        }

        private void Update()
        {
            if (health == null || health.IsDead) return;
            if (player == null) return;

            _stateTimer -= Time.deltaTime;
            _cooldownTimer -= Time.deltaTime;

            switch (_state)
            {
                case HEnum.EnemyState.Idle:
                    DecideEngage();
                    break;
                case HEnum.EnemyState.Chasing:
                    Chase();
                    break;
                case HEnum.EnemyState.WindingUp:
                    WindUp();
                    break;
                case HEnum.EnemyState.Attacking:
                    Attack();
                    break;
                case HEnum.EnemyState.Blocking:
                    // hold briefly then recover
                    if (_stateTimer <= 0f) SetState(HEnum.EnemyState.Recovering, _recover);
                    break;
                case HEnum.EnemyState.Staggered:
                    // can't act — handled by EnemyStagger
                    break;
                case HEnum.EnemyState.Recovering:
                    if (_stateTimer <= 0f) SetState(HEnum.EnemyState.Idle);
                    break;
            }
        }

        private void DecideEngage()
        {
            float dist = Vector3.Distance(transform.position, player.position);
            if (dist <= _range && _cooldownTimer <= 0f && Random.value < _aggression)
            {
                SetState(HEnum.EnemyState.WindingUp, _windup);
                return;
            }
            // otherwise chase if far
            if (dist > _range)
            {
                SetState(HEnum.EnemyState.Chasing);
            }
        }

        private void Chase()
        {
            if (_stateTimer <= 0f && Vector3.Distance(transform.position, player.position) <= _range)
            {
                SetState(HEnum.EnemyState.WindingUp, _windup);
                return;
            }

            _lastPlayerPos = player.position;
            if (_hasNav && _nav != null)
            {
                _nav.SetDestination(_lastPlayerPos);
            }
            else
            {
                Vector3 dir = (_lastPlayerPos - transform.position).normalized;
                // simple obstacle avoidance: raycast forward
                if (!Physics.Raycast(transform.position, dir, _range * 0.8f, obstacleLayer))
                {
                    transform.position += dir * 2.5f * Time.deltaTime;
                    transform.LookAt(new Vector3(_lastPlayerPos.x, transform.position.y, _lastPlayerPos.z));
                }
            }
        }

        private void WindUp()
        {
            // Face the player during telegraph
            Vector3 dir = (player.position - transform.position);
            dir.y = 0f;
            if (dir.magnitude > 0.01f) transform.LookAt(new Vector3(dir.x + transform.position.x, transform.position.y, dir.z + transform.position.z));

            if (_stateTimer <= 0f)
            {
                SetState(HEnum.EnemyState.Attacking, _active);
                _attackResolved = false;
            }
        }

        private void Attack()
        {
            if (!_attackResolved && _stateTimer <= _active * 0.6f)
            {
                _attackResolved = true;
                ResolveAttack();
            }

            if (_stateTimer <= 0f)
            {
                _cooldownTimer = _cooldown;
                SetState(HEnum.EnemyState.Recovering, _recover);
            }
        }

        private void ResolveAttack()
        {
            // Check if player is blocking/parrying
            var playerParry = player.GetComponent<ParrySystem>();
            float dist = Vector3.Distance(transform.position, player.position);

            EnemyAttackHit hit = new EnemyAttackHit(
                _damage,
                player,
                () => { /* resolved */ }
            );

            // If player is in parry window and the AI decides to be parryable, attempt parry resolution
            if (playerParry != null && playerParry.InParryWindow && Random.value < _parryChance)
            {
                playerParry.TryParry(hit);
                return;
            }

            // Player blocking without parry window: reduce damage, possible stagger
            var playerCombat = player.GetComponent<PlayerCombat>();
            if (playerParry != null && playerParry.IsBlocking && dist < _range + 1f)
            {
                // Reduced damage, small stamina drain on player already handled by block
                player.GetComponent<PlayerStamina>()?.Drain(_damage * 0.5f);
                hit.Applied();
                return;
            }

            // Full hit
            if (dist < _range + 1.2f)
            {
                var stamina = player.GetComponent<PlayerStamina>();
                var stagger = player.GetComponent<StaggerSystem>();
                if (stamina != null) stamina.Spend(_damage);
                stagger?.AddStaggerDamage(_damage * 0.5f);
                hit.Applied();
            }
            else
            {
                hit.Missed();
            }
        }

        // ---- Public hooks for EnemyAttackHit / EnemyHealth ----

        /// <summary>Called when this enemy's attack was parried.</summary>
        public void OnParried()
        {
            // Parried attacks stagger the attacker
            stagger?.AddStaggerDamage(50f);
            SetState(HEnum.EnemyState.Recovering, _recover);
        }

        /// <summary>Called when staggered (by EnemyStagger).</summary>
        public void OnStaggered()
        {
            SetState(HEnum.EnemyState.Staggered, 0f);
        }

        /// <summary>Called when the stagger window ends.</summary>
        public void OnStaggerEnd()
        {
            SetState(HEnum.EnemyState.Recovering, _reengagement);
        }

        /// <summary>Called on death.</summary>
        public void OnDeath()
        {
            _state = HEnum.EnemyState.Dead;
            if (_hasNav && _nav != null) _nav.enabled = false;
        }

        private void SetState(HEnum.EnemyState state, float timer)
        {
            _state = state;
            _stateTimer = timer;
        }
    }
}
