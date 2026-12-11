var Dialogue=Function.extend(ViewBase, function () {
	var _=this(Dialogue);
	Dialogue=_[Dialogue];

	function Dialogue() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_lastMessages=null;
		$this.m_lastNode=null;
		$this.m_lastConsulting=null;
		$this.m_lastLocale=null;
		$this.m_urls=new Map();
		$this.m_inputs=[];
	}

	Dialogue.Name='Dialogue';
	Dialogue.TitleKey='dialogue';
	Dialogue.MinimumWidth=340;
	Dialogue.Weight=0.42;

	'@@override'
	_['public'].GetLayout=function () {
		return String.raw`
<style>
.ca-app .ca-right{width:100%;height:100%;min-width:0;display:flex;flex-direction:column;min-height:0}
.ca-app .ca-messages{flex:1;min-height:0;overflow:auto;padding:14px}
.ca-app .ca-list{display:flex;flex-direction:column;gap:13px}
.ca-app .ca-message{max-width:88%;align-self:flex-start;border:1px solid #263653;background:#121d33;padding:11px 13px;border-radius:13px;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.55}
.ca-app .ca-message.ca-source,.ca-app .ca-thinking.ca-source{align-self:flex-end;background:#4a36f5;border-color:#4a36f5}
.ca-app .ca-message small{display:block;color:#a7b6cf;font-size:10px;margin-bottom:5px}
.ca-app .ca-message img,.ca-app .ca-message video{max-width:100%;max-height:230px;display:block;margin:5px 0 8px;border-radius:5px}
.ca-app .ca-message .ca-prompt{font-size:11px;border-top:1px solid #344563;margin-top:9px;padding-top:8px;color:#c5d1ef}
.ca-app .ca-divider{height:6px;flex:none;cursor:row-resize;background:#263248;touch-action:none}
.ca-app .ca-composer{height:148px;min-height:96px;max-height:min(400px,65%);flex:none;background:#101828;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.ca-app textarea{width:100%;height:100%;resize:none;overflow-y:auto;border:1px solid #354563;border-radius:9px;background:#090e19;color:#f3f5ff;padding:10px}
.ca-app .ca-input-row{display:flex;flex:1;min-height:0;gap:7px;align-items:flex-end}
.ca-app .ca-input-row textarea{flex:1}
.ca-app .ca-thinking{align-self:flex-start;max-width:88%;padding:10px 12px;background:#202447;border:1px solid #5140ef;border-radius:9px;color:#e5e7eb;font-size:12px}
.ca-app .ca-thinking:before{content:"";display:inline-block;width:10px;height:10px;margin-right:8px;border:2px solid #a899ff;border-top-color:transparent;border-radius:50%;vertical-align:middle;animation:ca-spin .8s linear infinite}
@keyframes ca-spin{to{transform:rotate(360deg)}}
.ca-app .ca-messages,.ca-app .ca-message-text{user-select:text;-webkit-user-select:text}
.ca-app .ca-message-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:5px}
.ca-app .ca-message-header small{margin-bottom:0}
.ca-app .ca-message-copy{flex:none;padding:1px 5px;font-size:10px;line-height:1.4;background:transparent;border:0;color:#b9c8e6}
.ca-app .ca-source .ca-message-copy{color:#fff}
</style>
<section class="ca-right"><div class="ca-messages" data-role="messages"><div class="ca-list" data-role="message-list"></div></div><div class="ca-divider" data-role="composer-divider" role="separator" aria-orientation="horizontal"></div><div class="ca-composer" data-role="composer"><div data-role="inputs" hidden></div><div class="ca-input-row"><textarea data-role="input" data-i18n-placeholder="input" placeholder="Discuss an idea, draw a rectangle, inspect code, or create a local tool…"></textarea><button class="ca-primary" data-control="send">Send</button><button data-control="stop" hidden>Stop</button></div></div></section>
`;
	};

	_['public'].GetInput=function () {
		let input=this.Node('input');
		let value=input?.value;
		if (null!=input) {
			input.value='';
		}
		return value;
	};

	_['public'].AddInput=function (value) {
		if (null==value) {
			return;
		}
		(_(this).m_inputs).push(value);
		_(this).ShowInputs();
	};

	_['protected'].HandleDrop=function (event) {
		if (0===(event.dataTransfer?.files?.length??0)) {
			return;
		}
		event.preventDefault();
		for (let index=0; index<(event.dataTransfer.files).length; index++) {
			let file=(event.dataTransfer.files)[index];
			this.AddInput(Media.From({mimeType:file.type||'application/octet-stream', title:file.name, data:file}));
		}
	};

	_['protected'].StartResize=function (event) {
		let divider=this.Node('composer-divider');
		let composer=this.Node('composer');
		let start=event.clientY;
		let height=composer.getBoundingClientRect().height;
		divider.setPointerCapture(event.pointerId);
		divider.onpointermove=(move) => {
			let maximum=Math.min(400, (composer.parentElement).clientHeight*0.65);
			composer.style.height=`${Math.max(Math.min(96, maximum), Math.min(maximum, height+start-move.clientY))}px`;
		};
		let stop=() => {
			divider.onpointermove=divider.onpointerup=divider.onpointercancel=null;
		};
		divider.onpointerup=divider.onpointercancel=stop;
		event.preventDefault();
	};

	_['protected'].ShowInputs=function () {
		let node=this.Node('inputs');
		if (null==node) {
			return;
		}
		let values=_(this).m_inputs;
		node.hidden=0===values.length;
		node.textContent=values.map((value) => value?.Title??(value?.constructor)?.name??'Content').join(', ');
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

	'@@override'
	_['public'].Dispose=function () {
		let $this=_(this);
		for (let url of $this.m_urls.values()) {
			URL.revokeObjectURL(url);
		}
		$this.m_urls.clear();
	};

	_['public'].Submit=function (workspace) {
		let text=String(this.GetInput()??'').trim();
		let values=0<text.length?[text, ..._(this).m_inputs]:[..._(this).m_inputs];
		if (0===values.length) {
			return Promise.resolve();
		}
		let conversation=workspace.Conversation;
		let inputs=values.map((value) => conversation.Post((this.props).Sender, value));
		_(this).m_inputs=[];
		_(this).ShowInputs();
		return conversation.Receive((this.props).Recipient, inputs);
	};

	'@@override'
	_['public'].HandleClick=function (event, workspace) {
		let target=event.target.closest?.('[data-control]');
		if ((null==target)||(true!==_(this).m_root?.contains(target))) {
			return;
		}
		if (target.dataset.control==='copy-message') {
			let message=workspace.Conversation.GetMessages().find((entry) => entry.Id===target.dataset.messageId);
			if (null!=message) {
				if (String===(message.Content)?.constructor) {
					return this.CopyText(message.Content);
				}
			}
			return;
		}
		if (target.dataset.control==='send') {
			return this.Submit(workspace);
		}
		if (target.dataset.control==='stop') {
			workspace.Conversation.Stop(this.props.Recipient);
		}
	};

	_['public'].CopyText=async function (value) {
		if (undefined!==navigator.clipboard?.writeText) {
			try {
				await navigator.clipboard.writeText(value);
				return;
			}
			catch (error) {
				console.warn('Clipboard API unavailable:', error);
			}
		}
		let input=document.createElement('textarea');
		input.value=value;
		input.style.position='fixed';
		input.style.opacity='0';
		document.body.appendChild(input);
		try {
			input.select();
			if (false===document.execCommand('copy')) {
				ThrowHelper.Throw('Unable to copy message.');
			}
		}
		finally {
			input.remove();
		}
	};

	'@@override'
	_['public'].HandleKeyDown=function (event, workspace) {
		if ((event.target!==this.Node('input'))||(event.key!=='Enter')||(true===event.shiftKey)||(true===event.isComposing)) {
			return;
		}
		event.preventDefault();
		return this.Submit(workspace);
	};

	'@@override'
	_['public'].Update=function (workspace, text, locale) {
		let $this=_(this);
		if (null==$this.m_root) {
			return;
		}
		$this.BindInput();
		$this.UpdateControls(workspace, text);
		let messages=workspace.Conversation.GetMessages();
		let pending=workspace.Conversation.GetParticipants().filter((participant) => workspace.Conversation.IsConsulting(participant));
		let list=this.Node('message-list');
		if (null==list) {
			$this.m_lastNode=null; return;
		}
		if (false===$this.NeedsRender(messages, pending, list, locale)) {
			return;
		}
		$this.RenderMessages(list, messages, pending, text);
		$this.CleanupUrls(messages);
		$this.m_lastMessages=messages;
		$this.m_lastNode=list;
		$this.m_lastConsulting=pending;
		$this.m_lastLocale=locale;
		let area=list.closest('.ca-messages');
		if (null!=area) {
			area.scrollTop=area.scrollHeight;
		}
	};

	_['protected'].BindInput=function () {
		let input=this.Node('input');
		input.ondragover=(event) => {
			if (true===event.dataTransfer?.types?.includes('Files')) {
				event.preventDefault();
			}
		};
		input.ondrop=(event) => _(this).HandleDrop(event);
		this.Node('composer-divider').onpointerdown=(event) => _(this).StartResize(event);
	};

	_['protected'].UpdateControls=function (workspace, text) {
		let root=_(this).m_root;
		new HtmlNode(root.querySelector('[data-control="send"]')).SetText(text('send'));
		_(this).ShowInputs();
		let stop=root.querySelector('[data-control="stop"]');
		if (null!=stop) {
			stop.hidden=!workspace.Conversation.IsConsulting(this.props.Recipient);
			stop.textContent=text('stop');
		}
	};

	_['protected'].NeedsRender=function (messages, pending, list, locale) {
		let $this=_(this);
		return (messages!==$this.m_lastMessages)||(pending.length!==($this.m_lastConsulting?.length??-1))
			||(false===pending.every((participant, index) => participant===$this.m_lastConsulting[index]))
			||(list!==$this.m_lastNode)||(locale!==$this.m_lastLocale);
	};

	_['protected'].RenderMessages=function (list, messages, pending, text) {
		let items=messages.map((message) => _(this).RenderMessage(message, text, list));
		for (let participant of pending) {
			let thinking=document.createElement('div');
			thinking.className=`ca-thinking${participant===this.props.Sender?' ca-source':''}`;
			thinking.setAttribute('role', 'status');
			thinking.setAttribute('aria-live', 'polite');
			thinking.textContent=`${participant.Name} · ${text('thinking')}`;
			items.push(thinking);
		}
		list.replaceChildren(...items);
	};

	_['protected'].RenderMessage=function (message, text, list) {
		let item=document.createElement('div');
		item.className=`ca-message${message.Sender===this.props.Sender?' ca-source':''}`;
		let header=document.createElement('div');
		header.className='ca-message-header';
		let time=document.createElement('small');
		time.textContent=`${message.Sender.Name} · ${message.Timestamp?.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})??''}`;
		header.appendChild(time);
		let copy=document.createElement('button');
		copy.type='button';
		copy.className='ca-message-copy';
		copy.dataset.control='copy-message';
		copy.dataset.messageId=message.Id;
		copy.textContent=text('copy');
		copy.hidden=String!==(message.Content)?.constructor;
		header.appendChild(copy);
		item.appendChild(header);
		let preview=_(this).RenderPreview(message.Content, list);
		if (null!=preview) {
			item.appendChild(preview);
		}
		let body=document.createElement('div');
		body.className='ca-message-text';
		body.textContent=String===(message.Content)?.constructor?message.Content:(message.Content)?.Title??((message.Content)?.constructor)?.name??'';
		item.appendChild(body);
		return item;
	};

	_['protected'].RenderPreview=function (content, list) {
		if (false===((content instanceof Media.Image)||(content instanceof Media.Video))) {
			return null;
		}
		let source=this.GetUrl(content);
		if (null===source) {
			return null;
		}
		let preview=document.createElement(content instanceof Media.Video?'video':'img');
		if (content instanceof Media.Video) {
			preview.controls=true;
			preview.playsInline=true;
			preview.preload='metadata';
		}
		preview.src=source;
		if (content instanceof Media.Image) {
			preview.alt='Media result';
		}
		preview.addEventListener(content instanceof Media.Video?'loadedmetadata':'load', () => {
			let area=list.closest('.ca-messages');
			if (null!=area) {
				area.scrollTop=area.scrollHeight;
			}
		});
		return preview;
	};

	_['protected'].CleanupUrls=function (messages) {
		let used=new Set(messages.map((message) => message.Content));
		for (let [media, url] of _(this).m_urls) {
			if (false===used.has(media)) {
				URL.revokeObjectURL(url);
				_(this).m_urls.delete(media);
			}
		}
	};

	_['protected'].m_lastMessages=null;
	_['protected'].m_lastNode=null;
	_['protected'].m_lastConsulting=null;
	_['protected'].m_lastLocale=null;
	_['protected'].m_urls=null;
	_['protected'].m_inputs=null;
});
