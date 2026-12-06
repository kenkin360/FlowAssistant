var Editor=Function.extend(ViewBase, function () {
	var _=this(Editor);
	Editor=_[Editor];

	function Editor(props) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_lastHistory=null;
		$this.m_lastHistoryNode=null;
		$this.m_urls=new Map();
		$this.m_mediaHistory=[];
		$this.m_selectedMediaId=null;
		$this.m_generating=false;
		this.ImageService=new ImageService(async (image) => {
			let source=new Image();
			source.src=`data:${image.mimeType};base64,${image.base64}`;
			await source.decode();
			if ((0===source.naturalWidth)||(0===source.naturalHeight)) {
				ThrowHelper.Throw('Unable to read image dimensions.');
			}
			return new Dimensions(source.naturalWidth, source.naturalHeight);
		});
		this.VideoService=new VideoService();
		props.Workspace.Modules.Register('ImageService', this.ImageService);
		props.Workspace.Modules.Register('VideoService', this.VideoService);
	}

	Editor.Name='Editor';
	Editor.TitleKey='editor';
	Editor.MinimumWidth=320;
	Editor.Weight=0.58;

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
.ca-app .ca-busy{position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:#080d16cd;z-index:2}
.ca-app .ca-history{flex:none;border-top:1px solid #273146;padding-top:9px}
.ca-app .ca-thumbs{display:flex;gap:7px;overflow-x:auto;padding:6px 0}
.ca-app .ca-thumbs button{padding:0;width:54px;height:54px;flex:none;overflow:hidden}
.ca-app .ca-thumbs button.ca-selected{border:2px solid #7062ff}
.ca-app .ca-thumbs img,.ca-app .ca-thumbs video{width:100%;height:100%;object-fit:cover;pointer-events:none}
.ca-app .ca-status{color:#a7b6cf;font-size:11px}
.ca-app .ca-pending{display:none;padding:8px;background:#1a1742;border:1px solid #5140ef;border-radius:9px;font-size:11px}
.ca-app .ca-pending button{width:100%;margin-top:6px}
</style>
<section class="ca-left"><div class="ca-toolbar"><strong data-i18n="editor">Editor</strong><div class="ca-buttons"><span class="ca-status" data-role="image-ratio"></span><button data-control="download" data-i18n="download">Download</button></div></div>
   <div class="ca-view"><img data-role="image" alt="Target image" hidden><video data-role="video" controls playsinline preload="metadata" hidden></video><div class="ca-empty" data-role="empty"><span data-i18n="empty">No media selected. Load an image or describe an idea in chat.</span><p><button class="ca-primary" data-control="select" data-i18n="media">＋ Media</button> <button data-control="camera" data-i18n="camera">Camera</button></p></div><div class="ca-busy" data-role="generating" data-i18n="generating">Generating image…</div></div>
   <div class="ca-history"><div class="ca-toolbar"><strong><span data-i18n="history">Media versions</span> (<span data-role="history-count">0</span>)</strong><div class="ca-buttons"><button data-control="select" data-i18n="media">＋ Media</button><button data-control="camera" data-i18n="camera">Camera</button></div></div><div class="ca-thumbs" data-role="history"></div></div>
   <div class="ca-toolbar"><span class="ca-status" data-i18n="ratio">Output ratio</span><div class="ca-buttons" data-role="ratios"><button data-ratio="original" data-i18n="original">Original</button><button data-ratio="16:9">16:9</button><button data-ratio="9:16">9:16</button><button data-ratio="1:1">1:1</button><button data-ratio="4:3">4:3</button><button data-ratio="3:4">3:4</button></div></div>
<div class="ca-pending" data-role="pending"><span data-role="pending-count"></span><div data-role="pending-list"></div><div class="ca-prompt" data-role="pending-prompt"></div><button data-control="copy-prompt" data-i18n="copyPrompt">Copy prompt</button><button class="ca-primary" data-control="generate" data-i18n="generate">Generate image from confirmed changes</button></div></section>
`;
	};

	_['public'].GetRatio=function () {
		return this.Node('ratios')?.querySelector('.ca-selected')?.dataset.ratio??'original';
	};

	_['public'].GetPrompt=function () {
		return this.Node('pending-prompt')?.textContent??'';
	};

	_['public'].SetRatio=function (ratio) {
		let buttons=this.Node('ratios')?.querySelectorAll('[data-ratio]')??[];
		if (false===[...buttons].some((button) => button.dataset.ratio===ratio)) {
			return;
		}
		for (let button of buttons) {
			button.classList.toggle('ca-selected', button.dataset.ratio===ratio);
		}
	};

	_['public'].GetUrl=function (media) {
		if (null==media?.Data) {
			return null;
		}
		let $this=_(this);
		if (false===$this.m_urls.has(media)) {
			$this.m_urls.set(media, URL.createObjectURL(media.Data));
		}
		return $this.m_urls.get(media);
	};

	_['public'].IsGenerating=function () {
		return _(this).m_generating;
	};

	_['public'].GetMediaHistory=function () {
		return _(this).m_mediaHistory;
	};

	_['public'].GetActiveMedia=function () {
		let $this=_(this);
		return $this.m_mediaHistory.find((item) => item.Id===$this.m_selectedMediaId)??null;
	};

	_['public'].GetCurrentMedia=function () {
		return this.GetActiveMedia()??_(this).m_mediaHistory[0]??null;
	};

	_['public'].SelectMediaVersion=function (id) {
		let media=this.GetMediaHistory().find((item) => item.Id===id);
		if (null==media) {
			return null;
		}
		_(this).m_selectedMediaId=media.Id;
		this.props.Workspace.Notify();
		return media;
	};

	_['public'].AddMedia=function (value) {
		let media=this.ToMedia(value);
		if (media instanceof Media) {
			let $this=_(this);
			if (false===$this.m_mediaHistory.includes(media)) {
				$this.m_mediaHistory=[media, ...$this.m_mediaHistory];
			}
			$this.m_selectedMediaId=media.Id;
		}
		this.props.Workspace.Notify();
		return media;
	};

	_['public'].GetLegacyMedia=async function (media) {
		if (null==media) {
			return null;
		}
		return {...media.toJSON(), base64: null!=media.Data?await media.ToBase64():undefined};
	};

	_['public'].ToMedia=function (value) {
		if ((null==value)||(value instanceof Media)) {
			return value;
		}
		return this.GetMediaHistory().find((entry) => entry.Id===value.id)??Media.From(value);
	};

	_['public'].GetRequestOptions=function (attachment) {
		return this.ImageService.GetRequestOptions(attachment instanceof Media?attachment:this.GetActiveMedia());
	};

	_['public'].GetAttachment=function (value) {
		return this.ImageService.GetAttachment(value);
	};

	_['public'].SelectMedia=async function () {
		let media=await this.ImageService.Select();
		for (let item of media) {
			this.AddMedia(item);
		}
		if (media.length>0) {
			let conversation=this.props.Workspace.Conversation;
			conversation.ReportResult(conversation.GetParticipant(), 'Media selected', media.at(-1));
		}
		return media;
	};

	_['public'].CaptureImage=async function () {
		let image=await this.ImageService.Capture();
		if (null!=image) {
			this.AddMedia(image);
			let conversation=this.props.Workspace.Conversation;
			conversation.ReportResult(conversation.GetParticipant(), 'Camera image captured', image);
		}
		return image;
	};

	_['public'].GenerateImage=async function (request) {
		let $this=_(this);
		if ((true===$this.m_generating)||(0===String(request.Prompt??'').trim().length)) {
			return null;
		}
		$this.m_generating=true;
		this.props.Workspace.Notify();
		try {
			let image=await this.ImageService.Generate(request, this.GetActiveMedia(), this.GetMediaHistory().length+1);
			this.AddMedia(image);
			let conversation=this.props.Workspace.Conversation;
			conversation.ReportResult(conversation.GetParticipant(), `Image generation completed: ${request.Prompt}`, image);
			return image;
		}
		finally {
			$this.m_generating=false;
			this.props.Workspace.Notify();
		}
	};

	_['public'].DownloadMedia=async function () {
		let selected=this.GetActiveMedia();
		if (selected instanceof Media.Video) {
			return this.VideoService.Download(selected);
		}
		if (selected instanceof Media.Image) {
			return this.ImageService.Download(selected);
		}
		return null;
	};

	_['public'].Invoke=async function (name, args, previous) {
		let selected=this.GetActiveMedia();
		let image=selected instanceof Media.Image?await this.GetLegacyMedia(selected):null;
		let current=previous??this.GetCurrentMedia();
		let media=current instanceof Media?current:this.ImageService.GetAttachment(current);
		let artifact=media===selected?image:null!=media?await this.GetLegacyMedia(media):current;
		let input={
			image
			, artifact
		};
		let value;
		if (name==='ImageService.Generate') {
			value=await this.ImageService.Generate(args, selected, this.GetMediaHistory().length+1);
		}
		else if (name==='VideoService.Generate') {
			value=await this.VideoService.Generate(args, selected);
		}
		else {
			value=await this.props.Workspace.Modules.Invoke(name, args, input);
		}
		value=await this.ImageService.CompleteInvocation(value, input, name);
		let attachment=this.ImageService.GetAttachment(value);
		if (null!=attachment) {
			this.AddMedia(attachment);
		}
		return value;
	};

	'@@override'
	_['public'].Dispose=function () {
		let video=this.Node('video');
		if (null!=video) {
			video.pause(); video.removeAttribute('src'); video.load();
		}
		let $this=_(this);
		for (let url of $this.m_urls.values()) {
			URL.revokeObjectURL(url);
		}
		$this.m_urls.clear();
	};

	'@@override'
	_['public'].HandleClick=async function (event, workspace) {
		let target=event.target.closest?.('[data-control],[data-ratio]');
		if ((null==target)||(true!==_(this).m_root?.contains(target))) {
			return;
		}
		if (0<(target.dataset.ratio?.length??0)) {
			this.SetRatio(target.dataset.ratio); return;
		}
		let controls=Object.assign(Object.create(null), {
			select: () => this.SelectMedia()
			, camera: () => this.CaptureImage()
			, download: () => this.DownloadMedia()
			, generate: () => this.GenerateImage(new ImageGenerationRequest(this.GetPrompt(), this.GetRatio(), this.GetActiveMedia() instanceof Media.Image))
			, 'copy-prompt': () => navigator.clipboard.writeText(this.GetPrompt())
		});
		await controls[target.dataset.control]?.();
	};

	'@@override'
	_['public'].Update=function (workspace, text) {
		if (null==_(this).m_root) {
			return;
		}
		let node=(role) => new HtmlNode(this.Node(role));
		let picture=node('image');
		let video=node('video');
		let image=picture.GetElement();
		let movie=video.GetElement();
		let selected=this.GetActiveMedia();
		let showImage=selected instanceof Media.Image?null!=selected.Data:false;
		let showVideo=selected instanceof Media.Video?null!=selected.Data:false;
		if (true===showImage?null!=image:false) {
			let source=this.GetUrl(selected);
			if (image.src!==source) {
				picture.SetSource(source);
			}
		}
		else if (null!=image?.getAttribute('src')) {
			image.removeAttribute('src');
		}
		picture.Show(showImage);
		if (true===showVideo?null!=movie:false) {
			let source=this.GetUrl(selected);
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
		node('empty').SetStyle('display', showImage||showVideo?'none':'block');
		let dimensions='';
		if (true===showImage) {
			if (null!=selected.Width) {
				if (null!=selected.Height) {
					dimensions=`${selected.Width} × ${selected.Height}`;
				}
			}
		}
		else if (true===showVideo) {
			dimensions=`${selected.DurationSeconds??'?'} s`;
		}
		node('image-ratio').SetText(dimensions);
		node('generating').SetStyle('display', this.IsGenerating()?'flex':'none');
		node('pending-count').SetText(text('promptDraft'));
		node('pending-list').SetStyle('display', 'none');
		if (null==this.Node('ratios')?.querySelector('.ca-selected')) {
			this.SetRatio('original');
		}
		let history=this.Node('history');
		let mediaHistory=this.GetMediaHistory();
		let $this=_(this);
		if (null!=history?((mediaHistory!==$this.m_lastHistory)||(history!==$this.m_lastHistoryNode)):false) {
			history.replaceChildren(...mediaHistory.map((media) => {
				let button=document.createElement('button');
				button.dataset.version=media.Id;
				button.title=media.Title??'Media';
				button.onclick=() => {
					try {
						this.SelectMediaVersion(media.Id);
					}
					catch (error) {
						ThrowHelper.Report(error, 'Media selection failed:');
					}
				};
				let source=((media instanceof Media.Image)||(media instanceof Media.Video))?this.GetUrl(media):null;
				let thumbnail=source===null?null:document.createElement(media instanceof Media.Video?'video':'img');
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
				if (null!=thumbnail) {
					thumbnail.src=source;
					if (media instanceof Media.Image) {
						thumbnail.alt=media.Title??'Media';
					}
					button.appendChild(thumbnail);
				}
				else {
					button.textContent=media.MimeType;
				}
				return button;
			}));
			$this.m_lastHistory=mediaHistory;
			$this.m_lastHistoryNode=history;
		}
		if (null!=history) {
			for (let button of history.children) {
				button.classList.toggle('ca-selected', button.dataset.version===selected?.Id);
			}
		}
		node('history-count').SetText(mediaHistory.length);
	};

	_['protected'].m_lastHistory=null;
	_['protected'].m_lastHistoryNode=null;
	_['protected'].m_urls=null;
	_['protected'].m_mediaHistory=null;
	_['protected'].m_selectedMediaId=null;
	_['protected'].m_generating=false;

	_['public'].ImageService=null;
	_['public'].VideoService=null;
});
