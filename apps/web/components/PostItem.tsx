import { SOURCE_LABEL, type Post } from "@retail-pulse/core";
import { fmtAgo, fmtDate, sentClass } from "./format";
import { External, Heart } from "./icons";

export function PostItem({ post }: { post: Post }) {
  const s = sentClass(post.sentiment);
  return (
    <article className="post">
      <div className="post-meta">
        <span className="source-tag">{SOURCE_LABEL[post.source]}</span>
        <span className="post-author">{post.author}</span>
        <time dateTime={post.createdAt} title={fmtDate(post.createdAt)}>{fmtAgo(post.createdAt)}</time>
        {post.sentiment && (
          <span className={`sent ${s}`}><span className={`net-dot ${s}`} />{post.sentiment}</span>
        )}
      </div>
      <p className="post-text">{post.text}</p>
      <div className="post-foot">
        {post.engagement > 0 && <span className="eng"><Heart size={13} />{post.engagement}</span>}
        <a href={post.url} target="_blank" rel="noreferrer" className="post-link">Open post<External size={12} /></a>
      </div>
    </article>
  );
}
