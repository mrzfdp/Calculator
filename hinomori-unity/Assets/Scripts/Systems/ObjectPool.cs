using System.Collections.Generic;
using UnityEngine;

namespace Hinomori
{
    /// <summary>
    /// Generic object pool for enemies, particles, projectiles, slash effects.
    /// Avoids per-frame allocation and GC pressure on mobile. ORIGINAL prototype.
    /// </summary>
    public class ObjectPool : MonoBehaviour
    {
        [SerializeField] private GameObject pooledObject;
        [SerializeField] private int initialSize = 20;
        [SerializeField] private int maxSize = 100;
        [SerializeField] private bool hideOnPool = true;

        private readonly Stack<GameObject> _pool = new Stack<GameObject>();
        private readonly List<GameObject> _active = new List<GameObject>();

        public GameObject PooledPrefab => pooledObject;

        private void Awake()
        {
            if (pooledObject == null) return;
            for (int i = 0; i < initialSize; i++)
            {
                var obj = pooledObject.Instantiate(transform);
                obj.SetActive(false);
                if (hideOnPool) obj.SetActive(false);
                _pool.Push(obj);
            }
        }

        /// <summary>Get (or create) a pooled instance. Activates it.</summary>
        public GameObject Get()
        {
            GameObject obj;
            if (_pool.Count > 0)
            {
                obj = _pool.Pop();
            }
            else if (_active.Count < maxSize)
            {
                if (pooledObject == null) return null;
                obj = pooledObject.Instantiate(transform);
            }
            else
            {
                return null; // at capacity
            }

            obj.SetActive(true);
            if (!_active.Contains(obj)) _active.Add(obj);
            return obj;
        }

        /// <summary>Return an instance to the pool (deactivate + push).</summary>
        public void Return(GameObject obj)
        {
            if (obj == null) return;
            obj.SetActive(false);
            _active.Remove(obj);
            _pool.Push(obj);
        }

        /// <summary>Return all active instances to the pool.</summary>
        public void Clear()
        {
            for (int i = _active.Count - 1; i >= 0; i--)
            {
                Return(_active[i]);
            }
        }

        private void OnDestroy()
        {
            // Ensure children are cleaned up
            for (int i = _active.Count - 1; i >= 0; i--)
            {
                if (_active[i] != null) Destroy(_active[i]);
            }
            foreach (var obj in _pool)
            {
                if (obj != null) Destroy(obj);
            }
        }
    }
}
