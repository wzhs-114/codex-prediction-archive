// Private to the installed bundle. CDP holds the only reference to poll.
// Check authorization both before crossing the process boundary and on reply.
export function createChannel() {
  let pending = [], sent = [], closed = false;
  const cancel = job => job.reject(Error('Archive unavailable'));
  function request(scope, authorized, action, value) {
    return new Promise((resolve,reject)=>{
      const job = {message:{scope:{...scope},action,value},authorized,resolve,reject};
      if (closed || !authorized() || pending.length >= 64) return cancel(job);
      pending.push(job);
    });
  }
  function poll(results) {
    if (closed) return null;
    for (const [i,job] of sent.entries()) {
      const result = results[i];
      if (result?.ok && job.authorized()) job.resolve(result.data);
      else cancel(job);
    }
    sent = pending.filter(job=>{
      if (job.authorized()) return true;
      cancel(job);
      return false;
    });
    pending = [];
    return sent.map(job=>job.message);
  }
  function close() {
    closed = true;
    for (const job of [...pending,...sent]) cancel(job);
    pending = sent = [];
  }
  return {request,poll,close};
}
