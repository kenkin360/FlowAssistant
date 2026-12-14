var Workspace=Function.extend(Object, function () {
	var _=this(Workspace);
	Workspace=_[Workspace];

	function Workspace(modules, diagnostics) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_root=null;
		$this.m_views=[];
		$this.m_urls=new Map();
		$this.m_diagnostics=diagnostics;
		$this.m_focused=null;
		$this.m_target=null;
		$this.m_nextZIndex=50;
		$this.m_started=false;
		this.Modules=modules;
		this.ImageService=new ImageService(async (image) => {
			let source=new Image();
			source.src='data:'+image.mimeType+';base64,'+image.base64;
			await source.decode();
			if ((0===source.naturalWidth)||(0===source.naturalHeight)) {
				ThrowHelper.Throw('Unable to read image dimensions.');
			}
			return new Dimensions(source.naturalWidth, source.naturalHeight);
		});
		this.VideoService=new VideoService();
		this.Modules.Register('Workspace', this);
		this.Modules.Register('ImageService', this.ImageService);
		this.Modules.Register('VideoService', this.VideoService);
	}

	Workspace.Views=['Editor', 'Dialogue'];
	Workspace.Loaded=[];

	Workspace.Load=async function (modules) {
		Workspace.Loaded=[];
		for (let name of Workspace.Views) {
			try {
				await modules.InstallAsync({name:name, source:Bundle.SourceUrl('views/'+name+'.js')});
				Workspace.Loaded.push(modules.Get(name));
			}
			catch (error) {
				ThrowHelper.Report(error, 'UI module failed to load: '+name);
			}
		}
	};

	_['public'].Mount=function (host) {
		let root=document.createElement('div');
		root.className='ca-app';
		root.style.cssText='position:fixed;inset:0;width:100%;height:100%';
		root.innerHTML=this.GetLayout();
		host.appendChild(root);
		_(this).m_root=root;
		root.onclick=(event) => {
			try {
				this.HandleClick(event);
			}
			catch (error) {
				ThrowHelper.Report(error, 'UI event failed:');
			}
		};
		this.Localize();
		this.OpenView('Editor');
		this.OpenView('Dialogue');
		this.ArrangeModals();
		this.Start(navigator.language).catch((error) => ThrowHelper.Report(error, 'UI event failed:'));
	};

	_['public'].OpenView=function (name) {
		let type=Workspace.Loaded.find((entry) => entry.Name===name);
		if (undefined===type) {
			return null;
		}
		let view=new type(this);
		let modal=new Modal(this.Text(type.TitleKey), type.MinimumWidth
			, () => this.Focus(view)
			, () => this.CloseView(view)
			, () => this.ArrangeModals(view));
		view.Modal=modal;
		_(this).m_views.push(view);
		let content=modal.Mount(_(this).m_root.querySelector('[data-slot="overlay"]'));
		view.Mount(content);
		if (view instanceof Dialogue) {
			this.Modules.Register('Conversation', view.Conversation);
			if (true===_(this).m_started) {
				view.Conversation.Start(navigator.language).catch((error) => ThrowHelper.Report(error, 'Conversation error:'));
			}
		}
		this.ArrangeModals(view);
		this.Focus(view);
		return view;
	};

	_['public'].CloseView=function (view) {
		let $this=_(this);
		if (false===$this.m_views.includes(view)) {
			return;
		}
		$this.m_views=$this.m_views.filter((entry) => entry!==view);
		view.Unmount();
		view.Modal.Dispose();
		if ($this.m_target===view) {
			$this.m_target=$this.m_views.find((entry) => entry instanceof Editor)??null;
		}
		if ($this.m_focused===view) {
			$this.m_focused=$this.m_views.at(-1)??null;
		}
		if (view instanceof Dialogue) {
			let remaining=this.GetDialogue();
			this.Modules.Register('Conversation', remaining?.Conversation??Conversation);
		}
		this.ReleaseUrls();
	};

	_['public'].Focus=function (view) {
		let $this=_(this);
		$this.m_focused=view;
		view.Modal.SetZIndex(++$this.m_nextZIndex);
		if (view instanceof Editor) {
			$this.m_target=view;
		}
		if (view instanceof Dialogue) {
			this.Modules.Register('Conversation', view.Conversation);
		}
	};

	_['public'].GetTargets=function () {
		return _(this).m_views.filter((view) => view instanceof Editor).map((view) => view.Id+': '+(view.Artwork.GetActiveMedia()?.Title??'Empty')).join('\n');
	};

	_['public'].GetEditor=function (id) {
		let $this=_(this);
		let editor=$this.m_target;
		if (null!=id) {
			editor=$this.m_views.find((view) => (view instanceof Editor)?view.Id===id:false);
			if (undefined===editor) {
				ThrowHelper.Throw('Target Editor is not open: '+id);
			}
		}
		return editor??$this.m_views.find((view) => view instanceof Editor)??null;
	};

	_['public'].SelectTarget=function (id, dialogue) {
		let editor=this.GetEditor(id);
		if (null===editor) {
			ThrowHelper.Throw('No Editor is open.');
		}
		if (dialogue instanceof Dialogue) {
			dialogue.TargetId=editor.Id;
		}
		else {
			_(this).m_target=editor;
		}
		return editor.Id;
	};

	_['public'].Start=async function (language) {
		try {
			await this.Modules.InitializeAsync();
		}
		catch (error) {
			ThrowHelper.Report(error, 'Module startup failed:');
		}
		_(this).m_started=true;
		for (let view of _(this).m_views) {
			if (view instanceof Dialogue) {
				view.Conversation.Start(language).catch((error) => ThrowHelper.Report(error, 'Conversation error:'));
			}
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

	_['public'].ReleaseUrls=function () {
		let $this=_(this);
		let used=[];
		for (let view of $this.m_views) {
			if (view instanceof Editor) {
				for (let media of view.Artwork.History) {
					used.push(media);
				}
			}
			if (view instanceof Dialogue) {
				for (let message of view.Conversation.GetMessages()) {
					used.push(message.Attachment);
				}
			}
		}
		for (let [media, url] of $this.m_urls) {
			if (false===used.includes(media)) {
				URL.revokeObjectURL(url);
				$this.m_urls.delete(media);
			}
		}
	};

	_['public'].GetDialogue=function () {
		let focused=_(this).m_focused;
		return focused instanceof Dialogue?focused:_(this).m_views.find((view) => view instanceof Dialogue)??null;
	};

	_['public'].SelectImage=async function (editor) {
		let image=await this.ImageService.Select();
		if (null!=image) {
			if (false===_(this).m_views.includes(editor)) {
				ThrowHelper.Throw('Target Editor was closed before the image arrived.');
			}
			editor.Artwork.Add(image);
			let dialogue=this.GetDialogue();
			dialogue?.Conversation.ReportResult(dialogue.GetAssistant(), 'Media selected', image);
		}
		return image;
	};

	_['public'].CaptureImage=async function (editor) {
		let image=await this.ImageService.Capture();
		if (null!=image) {
			if (false===_(this).m_views.includes(editor)) {
				ThrowHelper.Throw('Target Editor was closed before the camera image arrived.');
			}
			editor.Artwork.Add(image);
			let dialogue=this.GetDialogue();
			dialogue?.Conversation.ReportResult(dialogue.GetAssistant(), 'Camera image captured', image);
		}
		return image;
	};

	_['public'].DownloadMedia=function (editor) {
		let selected=editor.Artwork.GetActiveMedia();
		if (selected instanceof Media.Video) {
			return this.VideoService.Download(selected);
		}
		if (selected instanceof Media.Image) {
			return this.ImageService.Download(selected);
		}
		return null;
	};

	_['public'].Invoke=async function (name, args, previous, dialogue) {
		if (name==='Workspace.GetTargets') {
			return this.GetTargets();
		}
		if (name==='Workspace.SelectTarget') {
			return this.SelectTarget(args, dialogue);
		}
		let editor=this.GetEditor(args?.TargetId??dialogue?.TargetId);
		let artwork=editor?.Artwork;
		let selected=artwork?.GetActiveMedia()??null;
		let image=selected instanceof Media.Image?await artwork.GetLegacyMedia(selected):null;
		let current=previous??artwork?.GetCurrentMedia()??null;
		let media=current instanceof Media?current:this.ImageService.GetAttachment(current);
		let artifact=current;
		if (media===selected) {
			artifact=image;
		}
		else if (null!=media) {
			artifact=null!=artwork?await artwork.GetLegacyMedia(media):media;
		}
		let input={image, artifact};
		let value;
		if (name==='ImageService.Generate') {
			value=await this.ImageService.Generate(args, selected);
		}
		else if (name==='VideoService.Generate') {
			value=await this.VideoService.Generate(args, selected);
		}
		else if (true===name.startsWith('Conversation.')) {
			let method=name.split('.')[1];
			value=await dialogue.Conversation[method].call(dialogue.Conversation, args, input);
		}
		else {
			value=await this.Modules.InvokeAsync(name, args, input);
		}
		value=await this.ImageService.CompleteInvocation(value, input, name);
		let attachment=this.ImageService.GetAttachment(value);
		if (null!=attachment) {
			if (null===editor) {
				editor=this.OpenView('Editor');
			}
			if (false===_(this).m_views.includes(editor)) {
				ThrowHelper.Throw('Target Editor was closed before the result arrived.');
			}
			editor.Artwork.Add(attachment);
		}
		return value;
	};

	_['public'].GetLocale=function () {
		let locale=navigator.language??'en';
		return /^en(?:-|$)/i.test(locale)?'en':locale;
	};

	_['public'].Text=function (key) {
		return DisplayText.GetText(this.GetLocale(), key);
	};

	_['public'].Localize=function () {
		let root=_(this).m_root;
		for (let node of root.querySelectorAll('[data-i18n]')) {
			if (Object.prototype.hasOwnProperty.call(DisplayText.Default.Entries, node.dataset.i18n)) {
				node.textContent=this.Text(node.dataset.i18n);
			}
		}
		let navigation=root.querySelector('[data-role="navigation"]');
		navigation.replaceChildren(...Workspace.Loaded.map((view) => {
			let button=document.createElement('button');
			button.dataset.control='open-view';
			button.dataset.view=view.Name;
			button.textContent=this.Text(view.TitleKey);
			return button;
		}));
	};

	_['public'].HandleClick=function (event) {
		let target=event.target.closest?.('[data-control]');
		if ((null==target)||(true!==_(this).m_root.contains(target))) {
			return;
		}
		if (target.dataset.control==='debug-window') {
			_(this).m_diagnostics.Toggle();
		}
		else if (target.dataset.control==='open-view') {
			this.OpenView(target.dataset.view);
		}
	};

	_['public'].ArrangeModals=function (view) {
		let $this=_(this);
		let rect=$this.m_root.getBoundingClientRect();
		let header=$this.m_root.querySelector('header').offsetHeight;
		let views=$this.m_views;
		for (let index=0; index<views.length; index++) {
			let current=views[index];
			if (undefined!==view) {
				if (view!==current) {
					continue;
				}
			}
			let width=Math.max(current.constructor.MinimumWidth, Math.round(rect.width*0.58));
			let height=Math.max(272, Math.round(rect.height-header));
			let x=rect.left+Math.max(0, (rect.width-width)/2)+index*28;
			let y=rect.top+header+index*28;
			if (views.length===2) {
				let first=views[0];
				let weight=first.constructor.Weight+views[1].constructor.Weight;
				if (rect.width<=760) {
					width=Math.max(current.constructor.MinimumWidth, rect.width);
					height=Math.max(272, Math.round((rect.height-header)*current.constructor.Weight/weight));
					x=rect.left;
					y=rect.top+header+(index===0?0:Math.max(272, Math.round((rect.height-header)*first.constructor.Weight/weight)));
				}
				else {
					width=Math.max(current.constructor.MinimumWidth, Math.round(rect.width*current.constructor.Weight/weight));
					x=rect.left+(index===0?0:Math.max(first.constructor.MinimumWidth, Math.round(rect.width*first.constructor.Weight/weight)));
					y=rect.top+header;
				}
			}
			current.Modal.SetBounds(x, y, width, height);
		}
	};

	_['public'].Dispose=function () {
		let $this=_(this);
		for (let view of [...$this.m_views]) {
			this.CloseView(view);
		}
		for (let url of $this.m_urls.values()) {
			URL.revokeObjectURL(url);
		}
		$this.m_urls.clear();
		if (null!==$this.m_root) {
			$this.m_root.onclick=null;
			$this.m_root.remove();
			$this.m_root=null;
		}
	};

	_['public'].GetLayout=function () {
		return String.raw`
<style>
.ca-app{box-sizing:border-box;min-height:360px;display:flex;flex-direction:column;background:#090e19;color:#e5e7eb;font:14px system-ui,sans-serif}
.ca-app *{box-sizing:border-box}
.ca-app button,.ca-app textarea{font:inherit}
.ca-app button{cursor:pointer;color:#dbe4f4;background:#202e45;border:1px solid #35445b;border-radius:7px;padding:6px 10px}
.ca-app button:hover:not(:disabled){background:#344563}
.ca-app button.ca-primary,.ca-app button.ca-selected{background:#5140ef;color:white;border-color:#5140ef}
.ca-app header{height:52px;flex:none;display:flex;align-items:center;justify-content:space-between;padding:0 16px;background:#101828;border-bottom:1px solid #263248}
.ca-app header strong{font-size:15px}
.ca-app header small{display:block;color:#9ba8bc;font-size:11px}
.ca-app .ca-buttons{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ca-app .ca-overlay{position:absolute;inset:0;z-index:30;pointer-events:none}
.ca-app .ca-modal-content{width:100%;height:100%;min-height:0;display:flex;flex-direction:column}
</style>
<header><div><strong>FlowAssistant</strong><small data-i18n="tagline">Describe an edit to use local tools, or generate an image</small></div><div class="ca-buttons"><button data-control="debug-window">Debug</button><div class="ca-buttons" data-role="navigation"></div></div></header>
<div class="ca-overlay" data-slot="overlay"></div>
`;
	};

	_['public'].Modules=null;
	_['public'].ImageService=null;
	_['public'].VideoService=null;

	_['protected'].m_root=null;
	_['protected'].m_views=null;
	_['protected'].m_urls=null;
	_['protected'].m_diagnostics=null;
	_['protected'].m_focused=null;
	_['protected'].m_target=null;
	_['protected'].m_nextZIndex=50;
	_['protected'].m_started=false;
});
