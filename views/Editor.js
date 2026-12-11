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
   <div class="ca-view"><img data-role="image" alt="Target image" hidden><video data-role="video" controls playsinline preload="metadata" hidden></video><div class="ca-empty" data-role="empty"><span data-i18n="empty">No media selected. Load an image or describe an idea in chat.</span><p><button class="ca-primary" data-control="select" data-i18n="media">＋ Media</button></p></div><div class="ca-busy" data-role="generating" data-i18n="generating">Generating image…</div></div>
   <div class="ca-history"><div class="ca-toolbar"><strong><span data-i18n="history">Media versions</span> (<span data-role="history-count">0</span>)</strong><div class="ca-buttons"><button data-control="select" data-i18n="media">＋ Media</button></div></div><div class="ca-thumbs" data-role="history"></div></div>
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

	_['public'].GetAttachment=function (value) {
		if (value instanceof Media) {
			return value;
		}
		if (value?.artifact instanceof Media) {
			return value.artifact;
		}
		return value?.image instanceof Media?value.image:null;
	};

	_['public'].SelectMedia=async function () {
		let selected=await Flow.media.selectMultiple({filter:'all'});
		let media=[];
		for (let item of selected??[]) {
			let content=await _(this).GetContentAsync(item);
			let value={...content, id:`media_${Date.now()}_${media.length}`
				, title:content.name??'Imported media'};
			if (true===/^image\//.test(content.mimeType)) {
				let dimensions=await _(this).GetDimensionsAsync(content);
				value.width=dimensions.Width;
				value.height=dimensions.Height;
			}
			media.push(this.AddMedia(Media.From(value)));
		}
		if (media.length>0) {
			let conversation=this.props.Workspace.Conversation;
			conversation.ReportResult(this.props.Workspace.TargetParticipant, 'Media selected', media.at(-1));
		}
		return media;
	};

	_['public'].GenerateImage=async function (request) {
		let $this=_(this);
		if ((true===$this.m_generating)||(0===String(request.Prompt??'').trim().length)) {
			return null;
		}
		$this.m_generating=true;
		this.props.Workspace.Notify();
		try {
			let image=await _(this).CreateImageAsync(request, this.GetActiveMedia(), this.GetMediaHistory().length+1);
			this.AddMedia(image);
			let conversation=this.props.Workspace.Conversation;
			conversation.ReportResult(this.props.Workspace.TargetParticipant, `Image generation completed: ${request.Prompt}`, image);
			return image;
		}
		finally {
			$this.m_generating=false;
			this.props.Workspace.Notify();
		}
	};

	_['public'].DownloadMedia=async function () {
		let selected=this.GetActiveMedia();
		if (false===(selected instanceof Media)) {
			return null;
		}
		let mimeType=selected.MimeType;
		let extension=mimeType.includes('jpeg')?'jpg':mimeType.includes('webm')?'webm'
			:mimeType.includes('quicktime')?'mov':mimeType.startsWith('video/')?'mp4'
			:mimeType.startsWith('image/')?'png':'bin';
		let prefix=selected instanceof Media.Video?'generated_video_':'revised_concept_';
		return Flow.download({base64:await selected.ToBase64(), mimeType:mimeType
			, filename:`${prefix}${Date.now()}.${extension}`});
	};

	_['protected'].ToMediaResultAsync=async function (output, original, methodName) {
		if ((null==output)||(output instanceof Media)) {
			return output;
		}
		output=await _(this).GetResultContentAsync(output);
		if (null==output?.data) {
			if (0===(output?.base64?.length??0)) {
				return null;
			}
		}
		if (false===/^image\//.test(output.mimeType)) {
			return Media.From(output);
		}
		if (null!=output.data) {
			return Media.From(output);
		}
		let dimensions=await _(this).GetDimensionsAsync(output);
		return new Media.Image({id:`local_${Date.now()}_${Math.random().toString(36).slice(2)}`
			, base64:output.base64, mimeType:output.mimeType, width:dimensions.Width
			, height:dimensions.Height, title:output.title??`${original?.title??'Image'} · ${methodName}`});
	};

	_['protected'].GetResultContentAsync=async function (output) {
		if (null!=output?.data) {
			return output;
		}
		if (0<(output?.base64?.length??0)) {
			return output;
		}
		if ((0===(output?.mediaId?.length??0))||(0===(output?.mimeType?.length??0))) {
			return output;
		}
		return _(this).GetContentAsync(output);
	};

	_['protected'].GetContentAsync=async function (media) {
		if (0<(media?.base64?.length??0)) {
			if (0<(media?.mimeType?.length??0)) {
				return media;
			}
		}
		if (0===(media?.mediaId?.length??0)) {
			ThrowHelper.Throw('Media has neither content nor a mediaId.');
		}
		let content=await Flow.media.getBase64({mediaId:media.mediaId});
		if (0===(content?.base64?.length??0)) {
			ThrowHelper.Throw('Flow did not return media content.');
		}
		let mimeType=content.mimeType??media.mimeType;
		if (0===(mimeType?.length??0)) {
			ThrowHelper.Throw('Flow did not return a media MIME type.');
		}
		return {...media, ...content, mimeType};
	};

	_['protected'].GetDimensionsAsync=async function (image) {
		let width=image?.width??image?.Width;
		let height=image?.height??image?.Height;
		if ((0<width)&&(0<height)) {
			return new Dimensions(width, height);
		}
		let source=new Image();
		source.src=`data:${image.mimeType};base64,${image.base64}`;
		await source.decode();
		if ((0===source.naturalWidth)||(0===source.naturalHeight)) {
			ThrowHelper.Throw('Unable to read image dimensions.');
		}
		return new Dimensions(source.naturalWidth, source.naturalHeight);
	};

	_['protected'].GetAspectRatio=function (dimensions) {
		let a=dimensions.Width;
		let b=dimensions.Height;
		for (; 0!==b; ) {
			[a, b]=[b, a%b];
		}
		return `${dimensions.Width/a}:${dimensions.Height/a}`;
	};

	_['protected'].CreateImageAsync=async function (request, selected, version) {
		let image=true===request.UseCurrentImage?selected:null;
		let mediaId=image?.MediaId;
		let ratio=request.AspectRatio;
		if ((null==ratio)||('original'===ratio)) {
			ratio=null!=image?_(this).GetAspectRatio(await _(this).GetDimensionsAsync(image)):undefined;
		}
		if ((null!=image)&&(0===(mediaId?.length??0))) {
			let upload=await Flow.upload({base64:await image.ToBase64(), mimeType:image.MimeType, name:image.Title});
			mediaId=upload.mediaId;
		}
		let result=await Flow.generate.image({prompt:request.Prompt
			, referenceImageMediaIds:null!=mediaId?[mediaId]:undefined
			, aspectRatio:ratio, modelDisplayName:'🍌 Nano Banana 2.1'});
		result=await _(this).GetContentAsync(result);
		let dimensions=await _(this).GetDimensionsAsync(result);
		return new Media.Image({id:`ver_${Date.now()}`, base64:result.base64
			, mimeType:result.mimeType, mediaId:result.mediaId
			, width:dimensions.Width, height:dimensions.Height
			, title:null!=version?`Modified version #${version}`:'Generated image'});
	};

	_['protected'].CompleteInvocationAsync=async function (value, input, methodName) {
		let member=null!=value?.artifact?'artifact':null!=value?.image?'image':null;
		let output=null!=member?value[member]:value;
		let media=await _(this).ToMediaResultAsync(output, input?.image, methodName);
		if (false===(media instanceof Media)) {
			return value;
		}
		this.AddMedia(media);
		if (null!=member) {
			value[member]=media;
			return value;
		}
		return media;
	};

	_['public'].Invoke=async function (name, args, previous) {
		let selected=this.GetActiveMedia();
		let image=selected instanceof Media.Image?await this.GetLegacyMedia(selected):null;
		let current=previous??this.GetCurrentMedia();
		let media=current instanceof Media?current:this.GetAttachment(current);
		let artifact=media===selected?image:null!=media?await this.GetLegacyMedia(media):current;
		let input={
			image
			, artifact
		};
		let value=await this.props.Workspace.Modules.InvokeAsync(name, args, input);
		return _(this).CompleteInvocationAsync(value, input, name);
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
});
