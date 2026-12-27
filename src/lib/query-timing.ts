// TEMPORARY: timing logs for the queries that run when the signed-in Feed opens.
// Remove this file and its `timed(...)` call sites once the measurements are done.
let seq = 0;

export function timed<T>(label: string, query: PromiseLike<T>): Promise<T> {
  const id = `[feed-timing] ${label} #${++seq}`;
  const start = performance.now();
  console.time(id);
  return Promise.resolve(query).then(
    (res) => {
      console.timeEnd(id);
      console.log(`${id} start=${start.toFixed(0)}ms end=${performance.now().toFixed(0)}ms dur=${(performance.now() - start).toFixed(0)}ms`);
      return res;
    },
    (err) => {
      console.timeEnd(id);
      throw err;
    },
  );
}
