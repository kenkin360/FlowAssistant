var Editor=Function.extend(ViewBase, function () {
	var _=this(Editor);
	Editor=_[Editor];

	function Editor(workspace, artwork) {
		_['base'].apply(this, arguments);
		this.Artwork=artwork??null;
		_(this).m_lastHistory=null;
		_(this).m_lastHistoryNode=null;
	}

	Editor.Name='Editor';
	Editor.TitleKey='editor';
	Editor.MinimumWidth=320;
	Editor.Weight=0.58;

	_['public'].Attach=function (artwork) {
		let $this=_(this);
		$this.m_unsubscribe?.();
		$this.m_unsubscribe=null;
		this.Artwork=artwork;
		$this.m_lastHistory=null;
		if (null!=$this.m_root) {
			this.Subscribe();
			this.Update(this.Workspace, (key) => (this.Workspace).Text(key));
		}
	};

	'@@override'
	_['public'].Subscribe=function () {
		if (null===this.Artwork) {
			return;
		}
		_(this).m_unsubscribe=(this.Artwork).Subscribe(() => {
			(this.Workspace).ReleaseUrls();
			this.Update(this.Workspace, (key) => (this.Workspace).Text(key));
		});
	};

	'@@override'
	_['public'].GetLayout=function () {
		return String.raw`
<style>
.ca-app .ca-left{width:100%;height:100%;min-height:0;display:flex;flex-direction:column;padding:14px;gap:10px}
.ca-app .ca-toolbar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ca-app .ca-toolbar strong{font-size:12px;color:#a8b8d4}
.ca-app .ca-view{position:relative;flex:1;min-height:0;background:#080d16;border:1px solid #263248;border-radius:11px;display:flex;justify-content:center;align-items:center;overflow:hidden}
.ca-app .ca-view img,.ca-app .ca-view video{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px}
.ca-app .ca-empty{text-align:center;color:#98a7c3;max-width:290px;line-height:1.6}
.ca-app .ca-history{flex:none;border-top:1px solid #273146;padding-top:9px}
.ca-app .ca-thumbs{display:flex;gap:7px;overflow-x:auto;padding:6px 0}
.ca-app .ca-thumbs button{padding:0;width:54px;height:54px;flex:none;overflow:hidden}
.ca-app .ca-thumbs button.ca-selected{border:2px solid #7062ff}
.ca-app .ca-thumbs img,.ca-app .ca-thumbs video{width:100%;height:100%;object-fit:cover;pointer-events:none}
.ca-app .ca-status{color:#a7b6cf;font-size:11px}
</style>
<section class="ca-left"><div class="ca-toolbar"><strong data-i18n="editor">Editor</strong><div class="ca-buttons"><span class="ca-status" data-role="image-ratio"></span><button data-control="download" data-i18n="download">Download</button></div></div>
   <div class="ca-view"><img data-role="image" alt="Target image" hidden><video data-role="video" controls playsinline preload="metadata" hidden></video><div class="ca-empty" data-role="empty"><span data-i18n="empty">No media selected. Load an image or describe an idea in chat.</span><p><button class="ca-primary" data-control="select" data-i18n="media">＋ Media</button> <button data-control="camera" data-i18n="camera">Camera</button></p></div></div>
   <div class="ca-history"><div class="ca-toolbar"><strong><span data-i18n="history">Media versions</span> (<span data-role="history-count">0</span>)</strong><div class="ca-buttons"><button data-control="select" data-i18n="media">＋ Media</button><button data-control="camera" data-i18n="camera">Camera</button></div></div><div class="ca-thumbs" data-role="history"></div></div>
</section>
`;
	};

	'@@override'
	_['public'].Dispose=function () {
		let video=this.Node('video');
		if (null!=video) {
			video.pause();
			video.removeAttribute('src');
			video.load();
		}
	};

	'@@override'
	_['public'].HandleClick=async function (event, workspace) {
		let target=(event.target).closest?.('[data-control]');
		if ((null==target)||(true!==(_(this).m_root)?.contains(target))) {
			return;
		}
		let controls=Object.assign(Object.create(null), {
			select: () => workspace.EnsureArtwork(this).SelectImage()
			, camera: () => workspace.EnsureArtwork(this).CaptureImage()
			, download: () => (this.Artwork)?.Download()
		});
		await controls[(target.dataset).control]?.();
	};

	'@@override'
	_['public'].Update=function (workspace, text) {
		if (null==_(this).m_root) {
			return;
		}
		let selected=(this.Artwork)?.GetActiveMedia()??null;
		let mediaHistory=(this.Artwork)?.History??[];
		_(this).UpdateSelection(this, workspace, selected);
		_(this).UpdateHistory(this, workspace, selected, mediaHistory);
	};

	_['protected'].UpdateSelection=function (editor, workspace, selected) {
		let showImage=selected instanceof Media.Image?null!=selected.Data:false;
		let showVideo=selected instanceof Media.Video?null!=selected.Data:false;
		_(this).UpdateImage(editor, workspace, selected, showImage);
		_(this).UpdateVideo(editor, workspace, selected, showVideo);
		(new HtmlNode(editor.Node('empty'))).SetStyle('display', (showImage||showVideo)?'none':'block');
		(new HtmlNode(editor.Node('image-ratio'))).SetText(_(this).GetDimensions(selected, showImage, showVideo));
	};

	_['protected'].UpdateImage=function (editor, workspace, selected, showImage) {
		let picture=new HtmlNode(editor.Node('image'));
		let image=picture.GetElement();
		if (true===showImage?null!=image:false) {
			let source=workspace.GetUrl(selected);
			if (image.src!==source) {
				picture.SetSource(source);
			}
		}
		else if (null!=image?.getAttribute('src')) {
			image.removeAttribute('src');
		}
		picture.Show(showImage);
	};

	_['protected'].UpdateVideo=function (editor, workspace, selected, showVideo) {
		let video=new HtmlNode(editor.Node('video'));
		let movie=video.GetElement();
		if (true===showVideo?null!=movie:false) {
			let source=workspace.GetUrl(selected);
			if (movie.src!==source) {
				movie.src=source;
			}
		}
		else if (null!=movie?.getAttribute('src')) {
			movie.pause();
			movie.removeAttribute('src');
			movie.load();
		}
		video.Show(showVideo);
	};

	_['protected'].GetDimensions=function (selected, showImage, showVideo) {
		if (true===showImage) {
			if (null==selected.Width) {
				return '';
			}
			if (null==selected.Height) {
				return '';
			}
			return `${selected.Width} × ${selected.Height}`;
		}
		if (true===showVideo) {
			return `${selected.DurationSeconds??'?'} s`;
		}
		return '';
	};

	_['protected'].UpdateHistory=function (editor, workspace, selected, mediaHistory) {
		let history=editor.Node('history');
		let $this=_(this);
		if (null!=history?((mediaHistory!==$this.m_lastHistory)||(history!==$this.m_lastHistoryNode)):false) {
			history.replaceChildren(...mediaHistory.map((media) => _(this).CreateThumbnail(editor, media, workspace)));
			$this.m_lastHistory=mediaHistory;
			$this.m_lastHistoryNode=history;
		}
		if (null!=history) {
			for (let button of history.children) {
				(button.classList).toggle('ca-selected', (button.dataset).version===selected?.Id);
			}
		}
		(new HtmlNode(editor.Node('history-count'))).SetText(mediaHistory.length);
	};

	_['protected'].CreateThumbnail=function (editor, media, workspace) {
		let button=document.createElement('button');
		(button.dataset).version=media.Id;
		button.title=media.Title??'Media';
		button.onclick=() => {
			try {
				(editor.Artwork).SelectVersion(media.Id);
			}
			catch (error) {
				ThrowHelper.Report(error, 'Media selection failed:');
			}
		};
		let thumbnail=_(this).CreateThumbnailPreview(media, workspace);
		if (null!=thumbnail) {
			button.appendChild(thumbnail);
		}
		else {
			button.textContent=media.MimeType;
		}
		return button;
	};

	_['protected'].CreateThumbnailPreview=function (media, workspace) {
		if (false===((media instanceof Media.Image)||(media instanceof Media.Video))) {
			return null;
		}
		let source=workspace.GetUrl(media);
		if (null===source) {
			return null;
		}
		let thumbnail=document.createElement(media instanceof Media.Video?'video':'img');
		if (media instanceof Media.Video) {
			thumbnail.muted=true;
			thumbnail.playsInline=true;
			thumbnail.preload='metadata';
			thumbnail.onloadedmetadata=() => {
				if (thumbnail.duration>0.1) {
					thumbnail.currentTime=0.1;
				}
			};
		}
		thumbnail.src=source;
		if (media instanceof Media.Image) {
			thumbnail.alt=media.Title??'Media';
		}
		return thumbnail;
	};

	_['public'].Artwork=null;

	_['protected'].m_lastHistory=null;
	_['protected'].m_lastHistoryNode=null;
});
